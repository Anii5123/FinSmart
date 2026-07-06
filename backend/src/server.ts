import dotenv from 'dotenv';
import path from 'path';

// Load environmental variables
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import app from './app';
import { connectDB } from './config/db';
import { logger } from './config/logger';

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  // Establish database connection
  await connectDB();

  app.listen(PORT, () => {
    logger.info(`FinSmartAI core server listening on port ${PORT}`);
  });
};

startServer().catch((error) => {
  logger.error('Failed to initiate core server:', error);
  process.exit(1);
});
