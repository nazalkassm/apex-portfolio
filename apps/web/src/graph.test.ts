import { runGraph, resumeGraph, checkpointer } from './graph';
import { describe, test, expect, beforeEach, afterAll } from 'vitest';
import { rmSync } from 'fs';

describe('LangGraph with Checkpointing', () => {
  beforeEach(() => {
    // Clear SQLite data between tests
    try {
      checkpointer.db.exec('DELETE FROM checkpoints');
      checkpointer.db.exec('DELETE FROM writes');
    } catch (error) {
      // Tables might not exist yet, ignore error
    }
  });

  afterAll(() => {
    // Close connection and clean up
    checkpointer.db.close();
    // Clean up test database
    rmSync('./data', { recursive: true, force: true });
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
    // Messages accumulate through the graph execution
    expect(secondRun.messages.length).toBeGreaterThan(firstRun.messages.length);
  });

  test('should handle resuming non-existent thread', async () => {
    // When resuming a non-existent thread, it should start fresh
    const result = await resumeGraph('non-existent-thread');
    expect(result.isComplete).toBe(true);
    expect(result.messages).toBeDefined();
  });

  test('should checkpoint state at each node', async () => {
    const threadId = 'test-thread-checkpoint';
    
    // Run the graph
    await runGraph({ message: 'Test checkpointing' }, threadId);
    
    // Get the checkpointed state
    const workflow = (await import('./graph')).createGraph();
    const graph = workflow.compile({ checkpointer });
    const state = await graph.getState({ configurable: { thread_id: threadId } });
    
    expect(state).toBeDefined();
    expect(state.values.messages).toBeDefined();
    expect(state.values.wizardData).toBeDefined();
    expect(state.values.snapshotTaken).toBe(true);
    expect(state.values.isComplete).toBe(true);
  });

  test('should persist state to SQLite and resume after simulated crash', async () => {
    const threadId = 'test-thread-crash';
    
    // First execution - trigger failure
    const failedResult = await runGraph({ message: 'FAIL' }, threadId);
    expect(failedResult.error).toBe('Wizard node failed intentionally');
    
    // Simulate crash by creating new workflow instance
    const newWorkflow = (await import('./graph')).createGraph();
    const newGraph = newWorkflow.compile({ checkpointer });
    
    // Verify state persisted
    const persistedState = await newGraph.getState({ configurable: { thread_id: threadId } });
    expect(persistedState).toBeDefined();
    expect(persistedState.values.error).toBe('Wizard node failed intentionally');
    
    // Resume with corrected input
    const resumedResult = await resumeGraph(threadId, { message: 'Retry after crash' });
    expect(resumedResult.isComplete).toBe(true);
    expect(resumedResult.error).toBeNull();
  });
});