# ToneLens HTTP API

Run `npm ci && npm run dev` from the project root. Replace the local origin with `https://tonelens-rkpq.vercel.app` to use the public deployment. Use non-sensitive examples. The functions do not store submissions or log bodies. Hosting infrastructure still handles requests. No account, history or database is required.

| Method | Route | Response |
|---|---|---|
| GET | [/api/health](https://tonelens-rkpq.vercel.app/api/health) | Readiness after a sample prediction with every classifier, model count and version |
| GET | [/api/models](https://tonelens-rkpq.vercel.app/api/models) | Labels, feature counts, thresholds, accepted domains and request limits |
| POST | /api/analyze | Six predictions, review reason and up to five term contributions per classifier |
| POST | /api/batch | Predictions in request order, plus sentiment totals, unscored count and flagged count |
| GET | /api/compare | Whether a transformer host is configured. This does not test its availability. |
| POST | /api/compare | Optional transformer prediction for one message. Requires [separate setup](DEVELOPMENT.md#optional-transformer-comparison). |

## Example requests

```sh
curl http://localhost:8095/api/analyze -H 'Content-Type: application/json' \
  -d '{"text":"The acting was brilliant but the pacing was slow.","domain":"film"}'

curl http://localhost:8095/api/batch -H 'Content-Type: application/json' \
  -d '{"texts":["The support team fixed my problem.","The support team never fixed my problem."]}'
```

Send 1–100 messages per batch. Each must contain non-whitespace text and fit within 1,200 UTF-16 code units. Invalid rows reject the whole request. The browser-only CSV tool separately handles up to 1,000 records. Use `sentiment` (default), `food` or `film` for the domain. This selects the classifier for the review reason and summary. Every response from analyze and batch includes all six predictions and the first 12 hex characters of the model file’s SHA-256 digest.

Read `predictions[domain].label` and `predictions.sarcasm.scores.Sarcastic` for a single message. For batches start at `rows[i]`. A classifier with zero matching features returns null for both label and scores. Contributions describe the predicted class for multiclass models and the sarcastic class for the binary model. Character features affect scores but are omitted from term lists. Scores are uncalibrated.

The flagged count overlaps the sentiment totals. A missing prediction takes precedence over sarcasm, followed by low sentiment confidence (below 0.55). For validation failures expect HTTP 400, for an unsupported method 405 and for an unsupported prediction content type 415. A failed model load returns 503. The separate transformer proxy returns 503 when disabled and 502 on upstream failure. Configure traffic limits at the hosting layer before opening the service to high-volume clients.
