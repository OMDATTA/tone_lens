// Build the integration contract alongside the website so limits stay in sync.
import { documentLimits } from '../public/document.mjs';
const domain = { type: 'string', enum: ['sentiment', 'food', 'film'], default: 'sentiment' };
const text = { type: 'string', minLength: 1, maxLength: 1200 };
const list = (items, minItems = 1, maxItems = 100) => ({ type: 'array', items, minItems, maxItems });
const object = (properties, required = []) => ({ type: 'object', properties, required });
const single = object({ text, domain }, ['text']);
const labeled = (labels, task) =>
  object(
    {
      task: { type: 'string', enum: [task] },
      texts: list(text),
      labels: list({ type: 'string', enum: labels }),
    },
    task === 'sarcasm' ? ['task', 'texts', 'labels'] : ['texts', 'labels'],
  );
const error = {
  description: 'Invalid request or unavailable model',
  content: { 'application/json': { schema: object({ error: { type: 'string' } }, ['error']) } },
};
const paths = {};
function add(name, summary, request, example, keys) {
  const method = request ? 'post' : 'get';
  const response = {
    type: 'object',
    required: keys,
    properties: Object.fromEntries(keys.map((key) => [key, {}])),
  };
  paths['/api/' + name] = {
    [method]: {
      operationId: name,
      summary,
      ...(request
        ? {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: request, example } },
            },
          }
        : {}),
      responses: {
        200: { description: summary, content: { 'application/json': { schema: response } } },
        default: error,
      },
    },
  };
}
add('benchmarks', 'Inspect validation and test counts at 19 sarcasm cutoffs', null, null, [
  'version',
  'dataset',
  'threshold',
  'test',
  'validation',
]);
add(
  'explain',
  'Measure score changes after removing contributing terms',
  single,
  { text: 'Amazing, another meeting that could have been an email.' },
  ['domain', 'version', 'baseline', 'removals'],
);
add('health', 'Check model readiness', null, null, ['ready', 'version', 'models']);
add('models', 'List labels, domains, thresholds and request limits', null, null, [
  'models',
  'version',
  'limits',
  'domains',
]);
add(
  'analyze',
  'Score a message with six classifiers and return word contributions',
  single,
  { text: 'Great, another delay.' },
  ['version', 'domain', 'predictions', 'reason'],
);
add(
  'document',
  'Score English sentences in order with UTF-16 source offsets',
  object({ domain, text: { ...text, maxLength: documentLimits.characters } }, ['text']),
  { text: 'The service was excellent. The food was cold.', domain: 'food' },
  ['version', 'domain', 'sentences', 'totals'],
);
add(
  'batch',
  'Score up to 100 messages',
  object({ texts: list(text), domain }, ['texts']),
  { texts: ['Great service.', 'Too slow.'] },
  ['version', 'domain', 'summary', 'rows', 'unique', 'reasons', 'sarcasm'],
);
add(
  'pair',
  'Calculate percentage-point differences between two messages',
  object({ texts: list(text, 2, 2), domain }, ['texts']),
  { texts: ['It works.', 'It never works.'] },
  ['version', 'domain', 'rows', 'changes'],
);
add(
  'evaluate',
  'Evaluate sentiment counts, labeled texts or sarcasm thresholds',
  {
    oneOf: [
      object({ matrix: list(list({ type: 'integer', minimum: 0, maximum: 1000000 }, 3, 3), 3, 3) }, [
        'matrix',
      ]),
      labeled(['Positive', 'Negative', 'Neutral'], 'sentiment'),
      labeled(['Unmarked', 'Sarcastic'], 'sarcasm'),
    ],
  },
  { texts: ['Excellent.', 'Terrible.'], labels: ['Positive', 'Negative'] },
  [],
);
export const specification = {
  openapi: '3.1.0',
  info: {
    title: 'ToneLens inference API',
    version: '1.1.0',
    description: 'English classifiers. Scores are uncalibrated. Only send non-sensitive text.',
  },
  servers: [{ url: 'https://tonelens-rkpq.vercel.app' }, { url: 'http://localhost:8095' }],
  externalDocs: { url: 'https://github.com/OMDATTA/tone_lens/blob/main/docs/API.md' },
  paths,
};
