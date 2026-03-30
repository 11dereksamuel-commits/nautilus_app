import { ApolloServer } from '@apollo/server';
import { startServerAndCreateNextHandler } from '@as-integrations/next';
import { gql } from 'graphql-tag';
import { getDb, initInitialAgents, STUDIOS_MAP } from '@/core/db';

const typeDefs = gql`
  type Agent {
    name: String!
    studio: String!
    systemPrompt: String
    memoryJson: String
    tokenLimit: Int
    lastSync: String
  }

  type Studio {
    name: String!
    lead: String!
    subAgents: [String!]!
  }

  type ChatMessage {
    id: ID!
    studio: String!
    text: String
    sender: String!
    mediaUrl: String
    mediaType: String
    timestamp: String!
  }

  type Settings {
    key: String!
    value: String!
  }

  type Query {
    agents: [Agent!]!
    agent(name: String!): Agent
    studios: [Studio!]!
    needsOnboarding: Boolean!
    messages(studio: String!): [ChatMessage!]!
    setting(key: String!): Settings
    settings: [Settings!]!
  }

  type Mutation {
    setupNautilus(orchestratorName: String!, tone: String!): Boolean
    syncToDrive: Boolean
    sendMessage(studio: String!, text: String, sender: String!, mediaUrl: String, mediaType: String): ChatMessage
    updateSetting(key: String!, value: String!): Boolean
  }
`;

const resolvers = {
  Query: {
    agents: async () => {
      const db = await getDb();
      return await db.all('SELECT name, studio, system_prompt as systemPrompt, memory_json as memoryJson, token_limit as tokenLimit, last_sync as lastSync FROM agents');
    },
    agent: async (_: any, { name }: { name: string }) => {
      const db = await getDb();
      return await db.get('SELECT name, studio, system_prompt as systemPrompt, memory_json as memoryJson, token_limit as tokenLimit, last_sync as lastSync FROM agents WHERE name = ?', [name]);
    },
    studios: () => {
      return Object.entries(STUDIOS_MAP).map(([name, h]) => ({
        name,
        lead: h.lead,
        subAgents: h.subAgents
      }));
    },
    needsOnboarding: async () => {
      const db = await getDb();
      const res = await db.get('SELECT value FROM settings WHERE key = "CORE_CONFIGURED"');
      return res?.value !== "True";
    },
    messages: async (_: any, { studio }: { studio: string }) => {
      const db = await getDb();
      return await db.all('SELECT id, studio, text, sender, media_url as mediaUrl, media_type as mediaType, timestamp FROM chat_messages WHERE studio = ? ORDER BY timestamp ASC', [studio]);
    },
    setting: async (_: any, { key }: { key: string }) => {
      const db = await getDb();
      return await db.get('SELECT * FROM settings WHERE key = ?', [key]);
    },
    settings: async () => {
      const db = await getDb();
      return await db.all('SELECT * FROM settings');
    }
  },
  Mutation: {
    setupNautilus: async (_: any, { orchestratorName, tone }: { orchestratorName: string, tone: string }) => {
      const db = await getDb();
      await db.run('INSERT OR REPLACE INTO settings (key, value) VALUES ("CORE_NAME", ?)', [orchestratorName]);
      await db.run('INSERT OR REPLACE INTO settings (key, value) VALUES ("CORE_TONE", ?)', [tone]);
      await db.run('INSERT OR REPLACE INTO settings (key, value) VALUES ("CORE_CONFIGURED", "True")');
      await initInitialAgents();
      return true;
    },
    syncToDrive: async () => {
        // Placeholder for the Drive sync logic before cleanup
        console.log("Synchronizing to Drive before cleanup...");
        return true;
    },
    sendMessage: async (_: any, args: { studio: string, text: string, sender: string, mediaUrl?: string, mediaType?: string }) => {
      const db = await getDb();
      const id = Date.now().toString();
      await db.run(
        'INSERT INTO chat_messages (id, studio, text, sender, media_url, media_type) VALUES (?, ?, ?, ?, ?, ?)',
        [id, args.studio, args.text, args.sender, args.mediaUrl, args.mediaType]
      );
      return { id, ...args, timestamp: new Date().toISOString() };
    },
    updateSetting: async (_: any, { key, value }: { key: string, value: string }) => {
      const db = await getDb();
      await db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
      return true;
    }
  }
};

const server = new ApolloServer({
  typeDefs,
  resolvers,
});

const handler = startServerAndCreateNextHandler(server);

export { handler as GET, handler as POST };
