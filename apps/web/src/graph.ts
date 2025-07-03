import { StateGraph, Annotation } from '@langchain/langgraph';
import { BaseMessage, HumanMessage, AIMessage } from '@langchain/core/messages';
import { checkpointer } from './graphStore';

// Define the state annotation
const GraphState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (current, update) => current.concat(update),
  }),
  wizardData: Annotation<Record<string, any>>({
    reducer: (current, update) => ({ ...current, ...update }),
  }),
  snapshotTaken: Annotation<boolean>({
    reducer: (_, update) => update,
  }),
  isComplete: Annotation<boolean>({
    reducer: (_, update) => update,
  }),
  error: Annotation<string | null>({
    reducer: (_, update) => update,
  }),
});

// Node implementations
async function wizardNode(state: typeof GraphState.State) {
  console.log('Wizard node executing...');
  
  try {
    // Simulate wizard interaction
    const messages = state.messages || [];
    const lastMessage = messages[messages.length - 1];
    
    // Simulate potential failure point
    if (lastMessage?.content === 'FAIL') {
      throw new Error('Wizard node failed intentionally');
    }
    
    // Process wizard logic
    const wizardResponse = new AIMessage({
      content: `Wizard processed: ${lastMessage?.content || 'initial state'}`,
    });
    
    return {
      messages: [wizardResponse],
      wizardData: {
        step: (state.wizardData?.step || 0) + 1,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

async function snapshotNode(state: typeof GraphState.State) {
  console.log('Snapshot node executing...');
  
  // Simulate snapshot creation
  const snapshotData = {
    messages: state.messages,
    wizardData: state.wizardData,
    timestamp: new Date().toISOString(),
  };
  
  console.log('Snapshot created:', snapshotData);
  
  return {
    snapshotTaken: true,
  };
}

async function finishNode(state: typeof GraphState.State) {
  console.log('Finish node executing...');
  
  if (state.error) {
    console.error('Finishing with error:', state.error);
    return {
      isComplete: true,
      messages: [new AIMessage({ content: `Process failed: ${state.error}` })],
    };
  }
  
  return {
    isComplete: true,
    messages: [new AIMessage({ content: 'Process completed successfully!' })],
  };
}

// Conditional edge functions
function shouldContinue(state: typeof GraphState.State): string {
  if (state.error) {
    return 'finish';
  }
  if (state.snapshotTaken) {
    return 'finish';
  }
  return 'snapshot';
}

// Build the graph
export function createGraph() {
  const workflow = new StateGraph(GraphState)
    .addNode('wizard', wizardNode)
    .addNode('snapshot', snapshotNode)
    .addNode('finish', finishNode)
    .addEdge('__start__', 'wizard')
    .addConditionalEdges('wizard', shouldContinue)
    .addEdge('snapshot', 'finish');
  
  return workflow;
}


// Main execution function
export async function runGraph(
  input: { message: string },
  threadId: string = 'default-thread'
) {
  const workflow = createGraph();
  const graph = workflow.compile({ checkpointer });
  
  const initialState = {
    messages: [new HumanMessage({ content: input.message })],
    wizardData: {},
    snapshotTaken: false,
    isComplete: false,
    error: null,
  };
  
  const config = {
    configurable: {
      thread_id: threadId,
    },
  };
  
  // Execute the graph
  const result = await graph.invoke(initialState, config);
  
  return result;
}

// Resume function for failed executions
export async function resumeGraph(
  threadId: string,
  newInput?: { message: string }
) {
  const workflow = createGraph();
  const graph = workflow.compile({ checkpointer });
  
  const config = {
    configurable: {
      thread_id: threadId,
    },
  };
  
  // Get the current state
  const currentState = await graph.getState(config);
  
  if (!currentState) {
    throw new Error(`No saved state found for thread: ${threadId}`);
  }
  
  // If new input provided, add it to messages
  let updatedState = currentState.values;
  if (newInput) {
    updatedState = {
      ...currentState.values,
      messages: [...(currentState.values.messages || []), new HumanMessage({ content: newInput.message })],
      error: null, // Clear previous error
    };
  }
  
  // Resume execution
  const result = await graph.invoke(updatedState, config);
  
  return result;
}

// Export for testing
export { checkpointer, GraphState };