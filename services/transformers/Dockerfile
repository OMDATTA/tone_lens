FROM python:3.11-slim
WORKDIR /app
ENV HF_HOME=/tmp/hf TOKENIZERS_PARALLELISM=false OMP_NUM_THREADS=2
RUN pip install --no-cache-dir torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir transformers==4.57.3 emoji==0.6.0 fastapi uvicorn
COPY . .
USER 1000
EXPOSE 7860
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","7860","--no-access-log"]
