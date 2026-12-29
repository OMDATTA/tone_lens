# ToneLens HTTP API

Run `npm ci && npm run dev` from the project root. Replace the local origin with `https://tonelens-rkpq.vercel.app` to use the public deployment. Use non-sensitive examples. The functions do not store submissions or log bodies. Hosting infrastructure still handles requests. No account, history or database is required.

| Method | Route | Response |
|---|---|---|
| GET | [/api/health](https://tonelens-rkpq.vercel.app/api/health) | Readiness after a sample prediction with every classifier, model count and version |
| GET | [/api/models](https://tonelens-rkpq.vercel.app/api/models) | Labels, feature counts, thresholds, accepted domains and request limits |
| GET | [/api/benchmarks](https://tonelens-rkpq.vercel.app/api/benchmarks) | Validation and test counts for the deployed sarcasm model at 19 thresholds |
| POST | /api/explain | Changes in the original class score and sarcasm score after removing one term at a time |
| POST | /api/analyze | Six predictions, review reason and up to five term contributions per classifier |
| POST | /api/document | Sentence offsets, sentiment and sarcasm scores, review reasons and label changes |
| POST | /api/batch | Predictions in request order, plus summary, unique message count, review reasons and sarcasm totals |
| POST | /api/pair | Two messages scored together, with label changes and percentage-point shifts for each classifier |
| POST | /api/evaluate | Aggregate reviewer agreement, labeled sentiment benchmarks or a sarcasm threshold sweep |
| GET | /api/compare | Whether a transformer host is configured. This does not test its availability. |
| POST | /api/compare | Optional transformer prediction for one message. Requires [separate setup](DEVELOPMENT.md#optional-transformer-comparison). |

[Import the public OpenAPI description](https://tonelens-rkpq.vercel.app/openapi.json) to try the core endpoints. The optional transformer proxy has separate hosting requirements.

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

## Comparing messages and evaluating a model

The following examples use the same server as the requests above. The pair endpoint requires exactly two messages. In the response, `changes[model].changePP[label]` is 100 times the second score minus 100 times the first. A model that cannot score both texts returns a null change. In batch mode repeated messages are scored once per request after trimming whitespace. Every occurrence stays in its original position and contributes to the totals.

```sh
curl http://localhost:8095/api/pair -H 'Content-Type: application/json' \
  -d '{"texts":["The coffee was excellent.","The coffee was bitter."],"domain":"food"}'

curl http://localhost:8095/api/evaluate -H 'Content-Type: application/json' \
  -d '{"matrix":[[3,0,1],[0,2,0],[1,0,3]]}'

curl http://localhost:8095/api/evaluate -H 'Content-Type: application/json' \
  -d '{"texts":["Loved it.","The ending was awful."],"labels":["Positive","Negative"]}'

curl http://localhost:8095/api/evaluate -H 'Content-Type: application/json' \
  -d '{"task":"sarcasm","texts":["Great, another delay.","The train is late."],"labels":["Sarcastic","Unmarked"]}'
```

**Aggregate counts.** Rows are human judgments and columns are predictions. Both use Negative, Neutral, Positive in that order. Send a nonempty 3 × 3 matrix of integer counts from 0 through 1,000,000 per cell. The example has 8 agreements in 10 judgments. The browser excludes Unclear, unlabeled and unscored rows. Agreement with a reviewer can differ from accuracy on an independently labeled benchmark.

**Sentiment evaluation.** Supply one label for each of 1–100 texts. Each of the three domains reports its own scored and unscored counts. Compare coverage as well as scores. An empty scored subset yields null metrics. Macro F1 averages classes present in the predictions or reference labels. Weighted F1 uses the human class counts. Undefined precision, recall, F1 or Cohen’s κ is null.

**Sarcasm evaluation.** The API computes scores once and counts true positives, false positives, true negatives and false negatives at thresholds from 0.05 through 0.95 in steps of 0.05. A score equal to the threshold counts as positive. The API reports precision, recall and F1 for the Sarcastic class. Select a threshold on validation data and measure it on a separate test set. Requests never change the deployed threshold. The labeled examples here illustrate request formats only.

## Passages

The [reader](https://tonelens-rkpq.vercel.app/#passages) processes text locally. Calling the API sends the text to Vercel. This example runs in Colab using requests and pandas.

```python
import pandas as pd
import requests

text = "The service was excellent. The coffee was cold."
response = requests.post(
    "https://tonelens-rkpq.vercel.app/api/document",
    json={"text": text, "domain": "food"},
    timeout=30,
)
response.raise_for_status()
report = response.json()
source = text.encode("utf-16-le")
for row in report["sentences"]:
    row["sentence"] = source[2 * row["start"]:2 * row["end"]].decode("utf-16-le")
print(report["totals"])
display(pd.DataFrame(report["sentences"]))
```

Submit up to 12,000 UTF-16 code units in at most 80 English sentences, each up to 1,200 units. Start offsets are inclusive and end offsets are exclusive. In JavaScript use `text.slice(start, end)`. The response omits the original text. Segmentation uses the runtime’s English sentence rules, which can vary slightly between browsers and Node.

The sentiment score belongs to the top class. The sarcasm score always belongs to the sarcastic class. A null score means the classifier found no matching features. A label change requires two adjacent, scored sentences. Unscored sentences interrupt the comparison. Review flags count missing vocabulary, possible sarcasm or mixed sentiment. Inspect each passage in context before interpreting a change.

## Browser integrations

Server-side clients can use the public URLs directly. For an external browser app, the site operator can configure `TONELENS_ORIGINS` in Vercel with comma-separated exact origins including scheme and optional port, then redeploy. For example, `https://research.example,https://demo.example`. No wildcard or credentials are enabled. By default there are no external browser origins. This setting controls which third-party browser pages may read responses. It does not authenticate callers. The optional transformer proxy stays same-origin.

## Word removal and reference data

```sh
curl http://localhost:8095/api/explain -H 'Content-Type: application/json' \
  -d '{"domain":"sentiment","text":"Amazing, another meeting that could have been an email."}'

curl http://localhost:8095/api/benchmarks
```

The explanation endpoint considers up to five word or phrase contributions from each of the sentiment and sarcasm models. It removes every non-overlapping match of each distinct term from the normalized text and reruns both classifiers. The response keeps the original sentiment class fixed for the score comparison, even if the new top label changes. Deltas are in percentage points. A missing score gives a null delta. The results describe model sensitivity, not a causal interpretation of the author’s intent.

The benchmark endpoint publishes only aggregate counts and metrics for two iSarcasmEval English splits. Use `test.curve` and `validation.curve` separately. Each point includes the cutoff, tp, fp, tn, fn, precision, recall and F1. Undefined metrics are null. This reference response is cacheable for five minutes on the CDN. User-submitted inference results use no-store.
