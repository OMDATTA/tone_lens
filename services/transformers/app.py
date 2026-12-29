from pathlib import Path
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from transformers import AutoModelForSequenceClassification
import torch,json
from common import tokenizer_for,clean

app=FastAPI()
root=Path(__file__).parent/'models'
tasks={}
for key in ['sarcasm','sentiment']:
    path=root/key
    info=json.loads((path/'metrics.json').read_text())
    if info['task']!=key or info['demo']:
        raise RuntimeError('Use full training exports for both models.')
    tasks[key]=(tokenizer_for(key,path),AutoModelForSequenceClassification.from_pretrained(path).eval(),info)

class Message(BaseModel):
    text:str=Field(min_length=1,max_length=1200)

@app.get('/')
@app.get('/health')
def ready():
    return {'ready':list(tasks)}

@app.post('/predict')
@torch.inference_mode()
def predict(body:Message):
    text=clean(body.text)
    if not text:
        raise HTTPException(422,'Provide a nonempty message')
    result={}
    for k,(tok,model,meta) in tasks.items():
        x=tok(text,truncation=True,max_length=128,return_tensors='pt')
        scores=model(**x).logits.softmax(-1)[0].tolist()
        idx=int(scores[1]>=meta['threshold']) if k=='sarcasm' else scores.index(max(scores))
        result[k]={'label':meta['names'][idx],'scores':scores,'threshold':meta['threshold']}
    return result
