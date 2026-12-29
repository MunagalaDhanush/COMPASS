/** The API on your own computer. Put GEMINI_API_KEY in a file named .env, then run `npm run dev`. */
import { createServer } from 'node:http';
import handler from './vercel.ts';
createServer((req, res) => { req.headers.origin &&= `http://${req.headers.host}`; void handler(req, res); }).listen(8787, '127.0.0.1', () => console.log('API on http://localhost:8787'));
