# ToneLens

[Live demo](https://tonelens-rkpq.vercel.app/) · [Evaluation](https://tonelens-rkpq.vercel.app/#model-report) · [Research notes](docs/RESEARCH.md) · [Run the experiments](docs/DEVELOPMENT.md)

I built ToneLens to study a recurring problem in feedback analysis. A customer can write “Amazing” and still be complaining. ToneLens scores sentiment and sarcasm separately, then lets a reviewer test which words changed the result.

Six classifiers trained in Python run in the browser and through a Node.js API. On 14,209 food reviews, a specialist improved macro F1 from **0.474 to 0.624** over the social-post model. The sarcasm detector has a harder time. [Move its cutoff](https://tonelens-rkpq.vercel.app/#model-report) to see which errors a stricter rule trades away.

## Try changing one word

> Amazing, another meeting that could have been an email.

Open the [analyzer](https://tonelens-rkpq.vercel.app/#analyzer) and select **Test removal** in the header or **amazing** under **Word contributions**. ToneLens scores the sentence a second time with that word removed.

| Input | Positive score | Sarcasm score | Top sentiment |
|---|---:|---:|---|
| Original | 93.5% | 62.5% | Positive |
| Without “Amazing” | 16.7% | 73.1% | Neutral |

The positive score falls by 76.8 percentage points. The sarcasm score rises. The two models learned different associations, so ToneLens displays their predictions separately and leaves the interpretation to the reviewer.

<a href="https://tonelens-rkpq.vercel.app/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/night.png">
    <img src="docs/preview.png" alt="ToneLens showing the meeting example and the words influencing each prediction">
  </picture>
</a>

## What the experiments showed

I tested the same reviews with a general social-post classifier and a classifier trained on the corresponding review domain. Each row uses the same test records for both models.

| Test set | Reviews | Social model · macro F1 | Specialist · macro F1 |
|---|---:|---:|---:|
| Amazon Fine Food | 14,209 | 0.474 | **0.624** |
| Movie reviews | 1,706 | 0.390 | **0.520** |

Both specialists performed better. For food reviews, the split also kept product IDs separate across training and test data.

**A higher cutoff reduced the review queue at a cost.** On the same 1,393 iSarcasmEval test posts, raising the cutoff from 50% to 70% reduced the queue by 276 posts. It also missed 54 more sarcastic posts.

| Cutoff | Sent for review | Correct flags | False alarms | Missed sarcasm |
|---|---:|---:|---:|---:|
| 50% | 371 | 74 | 297 | 126 |
| 70% | 95 | 20 | 75 | 180 |

The default remains 50%. Precision was 19.9% and recall was 37.0%. I changed the selection objective after an earlier test run, so these results are exploratory. A fresh evaluation is needed before relying on these flags in a review workflow.

[Inspect all six confusion matrices](https://tonelens-rkpq.vercel.app/#model-report) · [Read the paired rewrite analysis](docs/RESEARCH.md#paired-rewrites)

## Using the site

- **[Passages](https://tonelens-rkpq.vercel.app/#passages)** reads up to 80 sentences locally. Select a numbered segment, filter for label changes, then export the sentence scores to CSV.
- **[API guide](docs/API.md)** includes a Python example for the same task. Import the [OpenAPI description](https://tonelens-rkpq.vercel.app/openapi.json) into a client to try the endpoints.
- **[Pair test](https://tonelens-rkpq.vercel.app/#pair-test)** scores two messages in one API call. Try adding “never” to a support review. Switch classifiers to see which labels moved, then download the score changes with the model version. Both messages go to Vercel when you click Compare pair.
- **[Batch review](https://tonelens-rkpq.vercel.app/#batch-review)** accepts a [CSV with a text column](sample.csv) or pasted messages. Assign a sentiment label to each message and filter for disagreements. **Evaluate labels** sends only nine counts to calculate agreement, Cohen’s κ and class metrics. Export before changing the input or closing the tab.
- **[Case study](https://tonelens-rkpq.vercel.app/#case-study)** compares hourly counts and sentiment shares for 93,665 English posts about the 2022 UK leadership transition. The sample describes posting activity and cannot establish public opinion.

Use the arrow keys while a workspace button has focus to switch tabs. Home and End jump to the first and last workspace. Drafts, filters and review labels stay in memory while you switch.

The sun, monitor and moon controls in the header select Day, System and Night. ToneLens follows your device by default and remembers manual changes in this browser. Turn on reduced motion in your operating system to skip transitions.

## Run locally

```sh
git clone https://github.com/OMDATTA/tone_lens.git
cd tone_lens
npm ci
npm run dev
```

Open [localhost:8095](http://localhost:8095). The six trained models ship with the site. Use Node.js 22 or newer. No training step or API key is required for the six models. Run `npm test` with Node.js 22 to check model parity, metrics, CSV handling, term removal and the API proxy.

## Implementation

[React](src) manages workspace navigation, predictions, class distributions, paired experiments and the paginated review table. The [Node.js API](docs/API.md) and browser use the same inference code. The API loads the model file once per warm function instance and identifies each release by its file hash.

Python and scikit-learn fit TF-IDF vectorizers and logistic regression models. A [JavaScript inference engine](public/engine.mjs) loads their vocabulary, IDF values, coefficients and intercepts. [Parity tests](tests/parity.mjs) compare its scores with saved Python outputs.

Single-message analysis and batch review run in the browser. The optional BERTweet and RoBERTa comparison sends the selected message to a separate service only when explicitly requested. The [transformer notebook](ToneLens_Transformers.ipynb) is a training workflow. The reported results above come from the local models.

[Datasets and limitations](docs/RESEARCH.md) · [Training, tests and deployment](docs/DEVELOPMENT.md) · [Kunal Datta](https://www.linkedin.com/in/kunal-datta-19bb91313/)
