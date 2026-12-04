import 'dotenv/config';
import { validateProduction } from './production-config.mjs';
if (process.env.NODE_ENV === 'production') validateProduction(process.env);
process.env.BODY_SIZE_LIMIT ??= '10M';
await import('../build/index.js');
