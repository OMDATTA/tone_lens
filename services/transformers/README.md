---
title: ToneLens Inference
sdk: docker
app_port: 7860
---

# Transformer inference

Copy the trained `models/` directory from the ToneLens transformer notebook export next to the Dockerfile. Each of `models/sentiment` (BERTweet) and `models/sarcasm` (RoBERTa) must include its tokenizer, model, configuration and metrics.json. The service rejects demo exports. Use only trusted, full training artifacts.

```sh
docker build -t tonelens-transformers .
docker run --rm -p 127.0.0.1:7860:7860 tonelens-transformers
```

GET /health lists loaded tasks. POST /predict accepts a JSON object with a text field. Input is truncated to 128 tokens. Scores are uncalibrated. Use a private host because the API relies on the host for access control. Keep weights and secrets outside the public repository.
