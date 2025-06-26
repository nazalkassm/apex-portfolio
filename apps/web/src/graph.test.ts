import { runGraph, resumeGraph, memory } from './graph';
import { describe, test, expect, beforeEach } from 'vitest';

describe('LangGraph with Checkpointing', () => {
  beforeEach(() => {
    // Clear memory between tests
    memory.storage.clear();
  });

  test('should execute graph successfully with normal input', async () => {
    const result = await runGraph({ message: 'Hello World' }, 'test-thread-1');
    
    expect(result.isComplete).toBe(true);
    expect(result.snapshotTaken).toBe(true);
    expect(result.error).toBeNull();
    expect(result.messages).toHaveLength(3); // Initial + wizard response + completion
    expect(result.wizardData.step).toBe(1);
  });

  test('should handle failure and allow resume', async () => {
    // First execution - trigger failure
    const failedResult = await runGraph({ message: 'FAIL' }, 'test-thread-fail');
    
    expect(failedResult.isComplete).toBe(true);
    expect(failedResult.error).toBe('Wizard node failed intentionally');
    expect(failedResult.messages[failedResult.messages.length - 1].content).toContain('Process failed');
    
    // Resume with corrected input
    const resumedResult = await resumeGraph('test-thread-fail', { message: 'Retry with success' });
    
    expect(resumedResult.isComplete).toBe(true);
    expect(resumedResult.error).toBeNull();
    expect(resumedResult.snapshotTaken).toBe(true);
    expect(resumedResult.messages[resumedResult.messages.length - 1].content).toBe('Process completed successfully!');
  });

  test('should maintain state across resume operations', async () => {
    // Initial run
    const firstRun = await runGraph({ message: 'Step 1' }, 'test-thread-state');
    expect(firstRun.wizardData.step).toBe(1);
    
    // Resume without error
    const secondRun = await resumeGraph('test-thread-state', { message: 'Step 2' });
    expect(secondRun.wizardData.step).toBe(2);
    expect(secondRun.messages).toHaveLength(5); // All accumulated messages
  });

  test('should throw error when resuming non-existent thread', async () => {
    await expect(resumeGraph('non-existent-thread')).rejects.toThrow(
      'No saved state found for thread: non-existent-thread'
    );
  });

  test('should checkpoint state at each node', async () => {
    const threadId = 'test-thread-checkpoint';
    
    // Run the graph
    await runGraph({ message: 'Test checkpointing' }, threadId);
    
    // Get the checkpointed state
    const workflow = (await import('./graph')).createGraph();
    const graph = workflow.compile({ checkpointer: memory });
    const state = await graph.getState({ configurable: { thread_id: threadId } });
    
    expect(state).toBeDefined();
    expect(state.values.messages).toBeDefined();
    expect(state.values.wizardData).toBeDefined();
    expect(state.values.snapshotTaken).toBe(true);
    expect(state.values.isComplete).toBe(true);
  });
});