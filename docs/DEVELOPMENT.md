# Development guide

Run commands from the repository root. The [application](../public) uses browser ES modules and locally hosted Public Sans and Source Serif 4 fonts. Font licenses are in [public/fonts](../public/fonts). The JavaScript tests need Node.js 22. They use only built-in modules.

## Development checks

1. Run `npm test` to verify that the exported model scores match Python, recompute per-class F1 from the confusion matrices, check hourly totals and exercise the CSV parser, term removal and proxy.
2. Install dependencies with `npm ci` and run `npm run dev`. This builds React with esbuild and serves the site and [API](API.md) on port 8095. Restart after editing.
3. Run the Playwright tests below in another terminal. The transformer response is simulated. Set `UPDATE_PREVIEW=1` when refreshing the README image.

## Exports and data handling

The analyzer can print the current result or save a JSON file including the input, scores and optional word-removal experiment. Batch review accepts up to 1,000 messages of 1,200 characters each. CSV uploads are limited to 3 MB. A quoted multiline field becomes a single message. Blank lines are skipped. Formula-like values receive a leading apostrophe in CSV exports.

The export keeps the original prediction and appends `human_sentiment`. Filtering never changes which rows are exported. Individual annotations remain in the browser. Evaluate labels sends only the three-by-three matrix of counts for the complete batch. Changing an included label invalidates the report. Search and filters affect the table only. Changing the batch text, replacing the file, changing domain or reloading clears the working set. Keep exported text out of public repositories.

## Rebuild the cutoff study

Run `python training/thresholds.py` from the root after fitting or replacing the models. An optional argument specifies the dataset cache directory. This uses the Python training dependencies and Node 22. The script checks the two English sarcasm CSVs against the recorded hashes, reuses the training split definitions and passes texts to Node through a local pipe. Only aggregate statistics go into server/thresholds.json.

The replay uses the same scoring convention as the training report, including the model intercept for an empty feature vector. Interactive predictions abstain in that situation. The build checks the weights digest and the original test confusion matrix before publishing the study. Rebuild the study whenever the combined weights change.

## Deploy on Vercel

Import this repository in Vercel. Select Other, keep the repository root, let vercel.json run `npm run build` and serve `dist`. Clear conflicting dashboard overrides. After deployment check /api/health and run Pair test. The local models work immediately. The transformer comparison needs the separate service below.

## Optional transformer comparison

1. Accept the [BERTweet access agreement](https://huggingface.co/vinai/bertweet-base) and give a fresh Colab GPU runtime access to a read-only HF_TOKEN secret. Run [ToneLens_Transformers.ipynb](../ToneLens_Transformers.ipynb). It fine-tunes RoBERTa on iSarcasmEval and BERTweet on TweetEval, validates the sarcasm threshold and reports test metrics. No transformer performance is claimed until training finishes.
2. Extract the generated service ZIP. The [Docker service source](../services/transformers) can also be used with the exported models directory. Upload its contents to a private Hugging Face Docker Space with the Dockerfile and models folder at the root. Keep checkpoints, private data and tokens out of the web repository.
3. In Vercel set TONELENS_API to the direct HTTPS Space origin ending in .hf.space, without /predict. Add HF_TOKEN as a separate server-side secret with read access only to the private Space. Redeploy. Protect the deployment and configure request limits before exposing a public inference route. The Space is private but the proxy can be called by site visitors.
4. Select Social posts and try a non-sensitive example. Run BERTweet + RoBERTa sends just that message through the Vercel function to the Space. Only the first 128 tokens are processed. The comparison leaves local predictions intact. Browser explanations and model reports apply to the local classifiers. If the service is asleep, wake it and retry. A static file server alone does not run the function.
5. Run `node tests/proxy.mjs` to test the Vercel handler against a simulated upstream. Verify the live integration after configuring the Space.

## Reproduce the experiment

Upload [ToneLens_Expanded.ipynb](../ToneLens_Expanded.ipynb) in Google Colab and run all on CPU. Allow around 330 MB of downloads. If a Kaggle download is blocked, place the matching unzipped CSV in cache/ and rerun the affected section. It fetches data, visualizes class balance, trains four candidates, evaluates the two original winners and four specialists, audits paraphrase pairs and downloads a deployable website. To refresh this repository copy all three JSON files from the new website into public/ together. The notebook includes an earlier demonstration interface. Keep the current website files from this repository when replacing the three JSON artifacts.

For a local run use Python 3.12 and a virtual environment from the repository root.

```sh
python -m pip install -r training/requirements.txt
python training/run.py
npm test
```

For browser tests install Playwright with `python -m pip install playwright` and `python -m playwright install chromium`. Start the local server above in another terminal and run `python tests/browser.py`. These checks do not retrain the models. Source URLs and SHA-256 fingerprints are in [report.json](../public/report.json). Upstream files and Colab package versions can change. Compare hashes before comparing metrics.
