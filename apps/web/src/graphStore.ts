import { SqliteSaver } from '@langchain/langgraph-checkpoint-sqlite';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

// Ensure data directory exists
const dbPath = './data/langgraph.db';
mkdirSync(dirname(dbPath), { recursive: true });

// Create and export the SQLite checkpointer
export const checkpointer = SqliteSaver.fromConnString(dbPath);