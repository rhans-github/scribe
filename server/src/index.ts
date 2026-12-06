import "./load-env.js";
import { createApp } from "./app.js";
import { loadScripture } from "./scripture.js";
import { sessionSecret } from "./session.js";

const port = Number(process.env.PORT ?? 3001);

sessionSecret();

const app = createApp();
const verses = await loadScripture();
app.listen(port, () => {
  console.log(`Scribe listening on ${port} (${verses} verses loaded)`);
});
