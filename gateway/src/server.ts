import { createApp } from './app';
import { loadConfig } from './config';

const config = loadConfig();
const app = createApp({ config });

app.listen(config.port, '0.0.0.0', () => {
  console.log(
    `[ticket-gateway] Listening on http://0.0.0.0:${config.port} (env=${config.nodeEnv}, firebase=${
      config.firebaseProjectId || 'demo-mode'
    })`
  );
});
