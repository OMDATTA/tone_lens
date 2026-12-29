import re
from transformers import BertweetTokenizer, RobertaTokenizerFast

def clean(text):
    # Preserve casing, emoji, negation and punctuation. Remove direct label cues.
    text = re.sub(r'(?i)#(?:sarcasm|sarcastic|irony)\b|(?<!\S)/s\s*$',' ',text)
    return ' '.join(text.split())

def tokenizer_for(task,source):
    if task=='sentiment':
        return BertweetTokenizer.from_pretrained(source,normalization=True)
    return RobertaTokenizerFast.from_pretrained(source)
