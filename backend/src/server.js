// Local development server: `npm run dev:api` (reads .env in the project root).
import 'dotenv/config';
import app from './app.js';

const port = Number(process.env.PORT || 5000);
app.listen(port, () => console.log(`API running on http://localhost:${port}/api`));
