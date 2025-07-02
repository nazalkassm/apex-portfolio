import { NextRequest, NextResponse } from 'next/server';
import { trace, flushAsync } from '@/lib/tracing';
import crypto from 'crypto';

// Verify webhook signature from AgentOps
function verifyWebhookSignature(
  payload: string,
  signature: string | null,
  secret: string
): boolean {
  if (!signature) return false;
  
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
}

export async function POST(request: NextRequest) {
  const traceId = crypto.randomUUID();
  
  return trace({
    id: traceId,
    name: 'rollback-webhook',
    metadata: {
      endpoint: '/api/rollback',
      method: 'POST',
    },
  }, async (span) => {
    try {
      // Verify this is from AgentOps
      const agentOpsHeader = request.headers.get('X-AgentOps-Webhook');
      if (agentOpsHeader !== 'true') {
        span.update({ 
          statusMessage: 'Invalid source - missing AgentOps header',
          output: { status: 'rejected' }
        });
        await flushAsync();
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        );
      }

      // Parse webhook payload
      const payload = await request.text();
      const data = JSON.parse(payload);
      
      span.update({ input: data });

      // Validate webhook signature if secret is configured
      const webhookSecret = process.env.AGENTOPS_WEBHOOK_SECRET;
      if (webhookSecret) {
        const signature = request.headers.get('X-AgentOps-Signature');
        if (!verifyWebhookSignature(payload, signature, webhookSecret)) {
          span.update({ 
            statusMessage: 'Invalid webhook signature',
            output: { status: 'rejected' }
          });
          await flushAsync();
          return NextResponse.json(
            { error: 'Invalid signature' },
            { status: 401 }
          );
        }
      }

      // Check if this is a test webhook
      if (data.test === true) {
        span.update({ 
          output: { status: 'test_success' },
          metadata: { ...span.metadata, test: true }
        });
        await flushAsync();
        return NextResponse.json({
          status: 'success',
          message: 'Test webhook received',
          mode: 'test'
        });
      }

      // Validate alert data
      if (data.event !== 'alert.triggered' || !data.alert) {
        span.update({ 
          statusMessage: 'Invalid webhook payload',
          output: { status: 'invalid_payload' }
        });
        await flushAsync();
        return NextResponse.json(
          { error: 'Invalid payload' },
          { status: 400 }
        );
      }

      const { alert } = data;
      
      // Check if it's a P95 latency alert
      if (alert.metric !== 'request_latency_p95') {
        span.update({ 
          statusMessage: `Ignoring non-latency alert: ${alert.metric}`,
          output: { status: 'ignored' }
        });
        await flushAsync();
        return NextResponse.json({
          status: 'ignored',
          message: 'Not a latency alert'
        });
      }

      // Check if latency exceeds threshold
      if (alert.value <= alert.threshold) {
        span.update({ 
          statusMessage: `Latency ${alert.value}s is below threshold ${alert.threshold}s`,
          output: { status: 'below_threshold' }
        });
        await flushAsync();
        return NextResponse.json({
          status: 'ignored',
          message: 'Latency below threshold'
        });
      }

      // Trigger GitHub Actions workflow
      const githubToken = process.env.GITHUB_TOKEN;
      const githubRepo = process.env.GITHUB_REPOSITORY || 'naz/apex-portfolio';
      
      if (!githubToken) {
        span.update({ 
          statusMessage: 'GitHub token not configured',
          output: { status: 'error' }
        });
        await flushAsync();
        return NextResponse.json(
          { error: 'GitHub integration not configured' },
          { status: 500 }
        );
      }

      // Trigger the workflow
      const workflowResponse = await fetch(
        `https://api.github.com/repos/${githubRepo}/actions/workflows/router-downgrade.yml/dispatches`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${githubToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ref: 'main',
            inputs: {
              alert_id: alert.id,
              metric_value: String(alert.value),
              threshold: String(alert.threshold),
              timestamp: alert.timestamp,
              reason: `P95 latency ${alert.value}s exceeded threshold ${alert.threshold}s`
            }
          })
        }
      );

      if (!workflowResponse.ok) {
        const error = await workflowResponse.text();
        span.update({ 
          statusMessage: `GitHub API error: ${workflowResponse.status}`,
          output: { status: 'github_error', error }
        });
        await flushAsync();
        return NextResponse.json(
          { error: 'Failed to trigger workflow' },
          { status: 500 }
        );
      }

      // Log successful rollback trigger
      const result = {
        status: 'success',
        message: 'Rollback workflow triggered',
        alert: {
          id: alert.id,
          metric: alert.metric,
          value: alert.value,
          threshold: alert.threshold,
          timestamp: alert.timestamp
        },
        workflow: {
          repository: githubRepo,
          workflow: 'router-downgrade.yml',
          ref: 'main'
        }
      };

      span.update({ 
        output: result,
        metadata: {
          ...span.metadata,
          rollback_triggered: true,
          latency_value: alert.value,
          latency_threshold: alert.threshold
        }
      });
      
      await flushAsync();
      return NextResponse.json(result);

    } catch (error) {
      span.update({ 
        statusMessage: error instanceof Error ? error.message : String(error),
        output: { status: 'error' }
      });
      await flushAsync();
      
      console.error('[Rollback API] Error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  });
}

// Health check endpoint
export async function GET() {
  return NextResponse.json({
    status: 'healthy',
    endpoint: '/api/rollback',
    configured: {
      github: !!process.env.GITHUB_TOKEN,
      webhookSecret: !!process.env.AGENTOPS_WEBHOOK_SECRET
    }
  });
}