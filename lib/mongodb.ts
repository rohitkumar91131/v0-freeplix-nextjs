import { MongoClient, Db } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || '';

let client: MongoClient | null = null;
let db: Db | null = null;

export async function connectToDatabase() {
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is not set');
  }

  if (client && db) {
    return { client, db };
  }

  client = new MongoClient(MONGODB_URI);
  await client.connect();
  db = client.db('freeplix');

  return { client, db };
}

export async function getDb() {
  const { db } = await connectToDatabase();
  return db;
}
