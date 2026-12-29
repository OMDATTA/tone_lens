# ToneLens

[Open the analyzer](https://tonelens-rkpq.vercel.app/) · [Batch review](https://tonelens-rkpq.vercel.app/#batch-review) · [Evaluation and methods](https://tonelens-rkpq.vercel.app/#model-report) · [Case study](https://tonelens-rkpq.vercel.app/#case-study)

**Six local NLP models with optional BERTweet and RoBERTa comparison**

A positive sentence can still be a complaint. ToneLens shows a sentiment distribution alongside a separate sarcasm flag. A reviewer can inspect the words behind each score or export a batch for closer reading.

![ToneLens analyzer with the results for a sarcastic meeting comment](docs/preview.png)

## What changed

Select Social posts, Food reviews or Movie reviews in Analyzer. Read the signed contribution plots to see which terms pushed each score up or down. Compare all three predictions and two emotion taxonomies side by side. Try the Film example to see a word-rating baseline alongside the model. Batch review lets you filter messages for human review while keeping every row in the export. The CSV includes both emotion labels plus the selected sentiment and sarcasm scores. Case study aggregates 93,665 unique English posts into 665 observed UTC hours, with a day selector. The final two classifiers below use different label vocabularies. Never add their scores together.

| Task | Training | Test | Specialist macro F1 | Social model on same test |
|---|---:|---:|---:|---:|
| Food sentiment | 57,252 | 14,209 | 0.624 | 0.474 |
| Movie sentiment | 6,822 | 1,706 | 0.520 | 0.390 |
| Six emotions | 77,902 | 19,476 | 0.879 | — |
| Thirteen moods, experimental | 31,185 | 7,797 | 0.187 | — |

**Why domain matters.** On the same held-out food reviews, switching from the social model to a food-specific model improved macro F1 by 0.149 before rounding. Products were held out by ID to reduce memorization. The 13-label classifier and original sarcasm detector are weak. Use them for error analysis. None of the new sources provides verified sarcasm labels.

## Source audit

Six uploaded notebooks describe four workflows. The base notebook equals copy 3, and copy 1 equals copy 2 byte for byte. They reference data files rather than containing the complete tables. The expanded pipeline retrieves matching public files, preserves existing targets, and uses each source once. Exact version equivalence to the original Drive files is unverified.

| Input and source | Raw rows | Role |
|---|---:|---|
| [text.csv](https://www.kaggle.com/datasets/nelgiriyewithana/emotions) | 416,809 | Exclude 6,613 overlapping rows before a seeded 100,000-row sample. Preserve sadness, joy, love, anger, fear and surprise. |
| [Emotion_classify_Data.csv](https://www.kaggle.com/datasets/abdallahwagih/emotion-dataset) | 5,937 | Check the six-class model against 5,934 unique examples of joy, anger and fear. Accuracy 89.4%. The sources overlap so this is not independent external validation. |
| [tweet_emotions.csv](https://www.kaggle.com/datasets/pashupatigupta/emotion-detection-from-text) | 40,000 | Train on original 13-category annotations. Keyword relabeling would discard information. |
| [Reviews.csv](https://www.kaggle.com/datasets/snap/amazon-fine-food-reviews) | 568,454 | Sample 80,000 before cleaning. Ratings 1–2 negative, 3 neutral, 4–5 positive. Split by product ID. |
| [movieReviews.txt](https://w3.cs.jmu.edu/spragunr/CS139/activities/sentiment_pa5/movieReviews.txt) | 8,529 | Public teaching copy matches the uploaded exercise's cat, dog and is word averages. Ratings 0–1 negative, 2 neutral, 3–4 positive. Word averages use training documents only, at least three per term. |
| [uk_pm.csv](https://www.kaggle.com/datasets/tejasurya/latest-elected-uk-prime-minister-rishi-sunak) | 113,578 | Aggregate predictions after English filtering, timestamp parsing and text deduplication. This sample cannot measure public opinion or accuracy. |

Specialists use balanced logistic regression and word TF-IDF. Split after removing empty, conflicting and duplicate normalized texts. These comparisons use distinct tasks. Class imbalance, lexical cues, time drift and repeated authors may affect transfer. See public/domains.json for per-class metrics and confusion matrices. The tutorial notebooks' neural checkpoints were not deployed. All six classifiers share one browser inference engine.

## Try it in three minutes

1. From the repository root run `python -m http.server 8095 --directory public` and open http://localhost:8095. Opening the HTML directly will block local JSON loading.
2. Analyze “Amazing, another meeting that could have been an email.” Compare it with “The train arrives at noon.” Change the wording to explore sensitivity.
3. Open Batch review, upload [sample.csv](sample.csv), analyze and export. Input must contain a text column. Line breaks in CSV fields become spaces. Text starting with formula characters gets an apostrophe in the export.
4. Open Model report for confusion matrices and a downloadable, machine-readable report. The default analyzer and CSV processing run locally without credentials. Only the explicit transformer comparison sends text to the server.

## Deploy on Vercel

Import this repository in Vercel. Select Other, keep the repository root, use the public output directory and leave the build command empty. The local models work immediately. The transformer comparison needs the separate service below.

## Optional transformer comparison

1. Accept the [BERTweet access agreement](https://huggingface.co/vinai/bertweet-base) and give a fresh Colab GPU runtime access to a read-only HF_TOKEN secret. Run [ToneLens_Transformers.ipynb](ToneLens_Transformers.ipynb). It fine-tunes RoBERTa on iSarcasmEval and BERTweet on TweetEval, validates the sarcasm threshold and reports test metrics. No transformer performance is claimed until training finishes.
2. Extract the generated service ZIP. Upload its contents to a private Hugging Face Docker Space with the Dockerfile and models folder at the root. Keep checkpoints, private data and tokens out of the web repository.
3. In Vercel set TONELENS_API to the direct HTTPS Space origin ending in .hf.space, without /predict. Add HF_TOKEN as a separate server-side secret with read access only to the private Space. Redeploy. Protect the deployment and configure request limits before exposing a public inference route. The Space is private but the proxy can be called by site visitors.
4. Select Social posts and try a non-sensitive example. Run BERTweet + RoBERTa sends just that message through the Vercel function to the Space. Only the first 128 tokens are processed. The comparison leaves local predictions intact. Browser explanations and model reports apply to the local classifiers. If the service is asleep, wake it and retry. A static file server alone does not run the function.
5. Run `node tests/proxy.mjs` to test the Vercel handler against a simulated upstream. Verify the live integration after configuring the Space.

## Reproduce the experiment

Upload [ToneLens_Expanded.ipynb](ToneLens_Expanded.ipynb) in Google Colab and run all on CPU. Allow around 330 MB of downloads. If a Kaggle download is blocked, place the matching unzipped CSV in cache/ and rerun the affected section. It fetches data, visualizes class balance, trains four candidates, evaluates the two original winners and four specialists, audits paraphrase pairs and downloads a deployable website. To refresh this repository copy all three JSON files from the new website into public/ together. The notebook embeds the original web template. Keep later UI edits in your repository.

For a local run use Python 3.12 and a virtual environment from the repository root.

```sh
python -m pip install -r training/requirements.txt
python training/run.py
node tests/parity.mjs
node tests/csv.mjs
```

For browser tests install Playwright with `python -m pip install playwright` and `python -m playwright install chromium`. Start the local server above in another terminal and run `python tests/browser.py`. These checks do not retrain the models. Source URLs and SHA-256 fingerprints are in [report.json](public/report.json). Upstream files and Colab package versions can change. Compare hashes before comparing metrics.

## Original social sentiment and sarcasm experiment

| Task | Train / validation / test | Validation metric | Words | Words + bigrams + character trigrams |
|---|---|---|---:|---:|
| Sentiment | 45,499 / 1,991 / 12,270 | Macro F1 | **.6500** | .6491 |
| Intended sarcasm | 2,759 / 690 / 1,393 | Positive F0.5 | .3463 | **.3632** |

Lowercase text, remove handles, URLs and explicit sarcasm labels, preserve contractions, selected emoji and punctuation. Drop empty examples and normalized duplicates, keeping training examples first. Related posts and authors may still overlap. Preserve the filtered TweetEval splits. Reserve a stratified 20% of iSarcasmEval training for validation. Fit sublinear TF-IDF and L2 logistic regression on training only. Balance classes for sarcasm. Select features independently per task. Export IDF, intercepts and coefficients as JSON. The browser reconstructs L2-normalized vectors, applies softmax or sigmoid and displays signed term contributions. These explain the linear score, not human intent.

### Exploratory test results

| Task | Precision | Recall | F1 |
|---|---:|---:|---:|
| Sentiment, macro | .587 | .589 | .584 |
| Sarcastic class | .199 | .370 | .259 |

The initial F1-based pilot selected a 0.20 cutoff and flagged too many messages. After seeing those test results, I switched the selection objective to validation F0.5, which favors precision. The new representation and 0.50 threshold reduced false alarms but also reduced recall from .865 to .370 and F1 from .266 to .259. These test estimates require confirmation on a fresh external sample. Of 200 sarcastic messages the deployed model found 74. It also flagged 297 ordinary messages. A score is not a calibrated probability. The 55% low-sentiment-confidence rule is a review heuristic.

**Paired audit.** In 173 validation pairs the original received a higher sarcasm score than its author's literal rewrite in 60.1% of cases. Both crossed the threshold in the correct direction in 22.0% of cases. Mean score difference was +.038 with a 95% paired bootstrap interval of +.006 to +.070. The same validation set informed model selection. Ranking and correct classification are different tasks.

## Scope and next experiment

Use as an educational prototype. No joint labels validate an inferred “true sentiment”. Unseen vocabulary, negation, humor, dialect, missing conversation and shifted topics can change these scores. Do not make decisions about individuals from flags. Keep private datasets, exports and notebook outputs out of GitHub. Before adapting to customer feedback, collect a permitted domain-specific test set with both labels. Freeze the protocol, compare against a fine-tuned transformer and report precision at a fixed human-review budget.

## Data credits

- Barbieri et al. (2020), [TweetEval](https://aclanthology.org/2020.findings-emnlp.148/), [data repository](https://github.com/cardiffnlp/tweeteval). Sentiment labels derive from SemEval Twitter sentiment tasks.
- Abu Farha, Oprea, Wilson and Magdy (2022), [iSarcasmEval](https://aclanthology.org/2022.semeval-1.111/), [data repository](https://github.com/iabufarha/iSarcasmEval). English Task A uses author labels.

Raw training data is excluded. Check upstream terms before redistribution or commercial use. The exported vocabulary includes learned terms from social media and may contain offensive language.

[Kunal Datta](https://github.com/OMDATTA)
