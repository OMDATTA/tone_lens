# Evaluation notes

[Back to ToneLens](../README.md) · [Interactive model report](https://tonelens-rkpq.vercel.app/#model-report)

## Test results

| Model | Train | Validation | Test | F1 | Averaging |
|---|---:|---:|---:|---:|---|
| Social sentiment | 45,499 | 1,991 | 12,270 | 0.584 | Macro |
| Intended sarcasm | 2,759 | 690 | 1,393 | 0.259 | Sarcastic class |
| Food reviews | 57,252 | — | 14,209 | 0.624 | Macro |
| Movie reviews | 6,822 | — | 1,706 | 0.520 | Macro |
| Six emotions | 77,902 | — | 19,476 | 0.879 | Macro |
| Thirteen moods | 31,185 | — | 7,797 | 0.187 | Macro |

Macro F1 gives every class equal weight. The sarcasm task reports F1 for the sarcastic class to keep the rare label visible. These tasks cover different texts and label sets. A single average across them would obscure those differences. The mood model is experimental.

## Data sources

The social models use [TweetEval sentiment](https://github.com/cardiffnlp/tweeteval) and [iSarcasmEval English Task A](https://github.com/iabufarha/iSarcasmEval). Use [report.json](../public/report.json) for source URLs, hashes, validation scores and test counts. The other six inputs are listed below.

| Input and source | Raw rows | Role |
|---|---:|---|
| [text.csv](https://www.kaggle.com/datasets/nelgiriyewithana/emotions) | 416,809 | Exclude 6,613 overlapping rows before a seeded 100,000-row sample. Preserve sadness, joy, love, anger, fear and surprise. |
| [Emotion_classify_Data.csv](https://www.kaggle.com/datasets/abdallahwagih/emotion-dataset) | 5,937 | Check the six-class model against 5,934 unique examples of joy, anger and fear. Accuracy 89.4%. The sources overlap so this is not independent external validation. |
| [tweet_emotions.csv](https://www.kaggle.com/datasets/pashupatigupta/emotion-detection-from-text) | 40,000 | Train on original 13-category annotations. Keyword relabeling would discard information. |
| [Reviews.csv](https://www.kaggle.com/datasets/snap/amazon-fine-food-reviews) | 568,454 | Sample 80,000 before cleaning. Ratings 1–2 negative, 3 neutral, 4–5 positive. Split by product ID. |
| [movieReviews.txt](https://w3.cs.jmu.edu/spragunr/CS139/activities/sentiment_pa5/movieReviews.txt) | 8,529 | Ratings 0–1 negative, 2 neutral, 3–4 positive. Word averages use training documents only, at least three per term. |
| [uk_pm.csv](https://www.kaggle.com/datasets/tejasurya/latest-elected-uk-prime-minister-rishi-sunak) | 113,578 | Aggregate predictions after English filtering, timestamp parsing and text deduplication. This sample cannot measure public opinion or accuracy. |

Specialists use balanced logistic regression and word TF-IDF. Split after removing empty, conflicting and duplicate normalized texts. These comparisons use distinct tasks. Class imbalance, lexical cues, time drift and repeated authors may affect transfer. See [domains.json](../public/domains.json) for per-class metrics and confusion matrices. All six classifiers share one browser inference engine.

## Feature selection

| Task | Train / validation / test | Validation metric | Words | Words + bigrams + character trigrams |
|---|---|---|---:|---:|
| Sentiment | 45,499 / 1,991 / 12,270 | Macro F1 | **.6500** | .6491 |
| Intended sarcasm | 2,759 / 690 / 1,393 | Positive F0.5 | .3463 | **.3632** |

Lowercase text, remove handles, URLs and explicit sarcasm labels, preserve contractions, selected emoji and punctuation. Drop empty examples and normalized duplicates, keeping training examples first. Related posts and authors may still overlap. Preserve the filtered TweetEval splits. Reserve a stratified 20% of iSarcasmEval training for validation. Fit sublinear TF-IDF and L2 logistic regression on training only. Balance classes for sarcasm. Select features independently per task. Export IDF, intercepts and coefficients as JSON. The browser reconstructs L2-normalized vectors, applies softmax or sigmoid and displays signed term contributions. Contributions describe the fitted model. They cannot establish author intent.

### Exploratory test results

| Task | Precision | Recall | F1 |
|---|---:|---:|---:|
| Sentiment, macro | .587 | .589 | .584 |
| Sarcastic class | .199 | .370 | .259 |

The initial F1-based pilot selected a 0.20 cutoff and flagged too many messages. After seeing those test results, I switched the selection objective to validation F0.5, which favors precision. The new representation and 0.50 threshold reduced false alarms but also reduced recall from .865 to .370 and F1 from .266 to .259. These test estimates require confirmation on a fresh external sample. Of 200 sarcastic messages the deployed model found 74. It also flagged 297 ordinary messages. A score is not a calibrated probability. The 55% low-sentiment-confidence rule is a review heuristic.

## Paired rewrites

In 173 validation pairs the original received a higher sarcasm score than its author's literal rewrite in 60.1% of cases. Both crossed the threshold in the correct direction in 22.0% of cases. Mean score difference was +.038 with a 95% paired bootstrap interval of +.006 to +.070. The same validation set informed model selection. Ranking and correct classification are different tasks.

## Limits and next experiment

Use as an educational prototype. No joint labels validate an inferred “true sentiment”. Unseen vocabulary, negation, humor, dialect, missing conversation and shifted topics can change these scores. Do not make decisions about individuals from flags. Keep private datasets, exports and notebook outputs out of GitHub. Before adapting to customer feedback, collect a permitted domain-specific test set with both labels. Freeze the protocol, compare against a fine-tuned transformer and report precision at a fixed human-review budget.

## Data credits

- Barbieri et al. (2020), [TweetEval](https://aclanthology.org/2020.findings-emnlp.148/), [data repository](https://github.com/cardiffnlp/tweeteval). Sentiment labels derive from SemEval Twitter sentiment tasks.
- Abu Farha, Oprea, Wilson and Magdy (2022), [iSarcasmEval](https://aclanthology.org/2022.semeval-1.111/), [data repository](https://github.com/iabufarha/iSarcasmEval). English Task A uses author labels.

Raw training data is excluded. Check upstream terms before redistribution or commercial use. The exported vocabulary includes learned terms from social media and may contain offensive language.

## How the explanation works

The contribution chart multiplies each L2-normalized TF-IDF feature by its fitted class coefficient. The display shows at most five words or phrases per model. Character trigrams and the intercept can still affect the prediction. A contribution to a logit cannot be interpreted as a percentage change.

Selecting a term removes every non-overlapping match from the normalized token sequence. The analyzer then recalculates features and scores. Removing a term changes vector normalization and can create new neighboring phrases. This experiment measures model sensitivity, with no claim about the cause of a writer's sentiment.
