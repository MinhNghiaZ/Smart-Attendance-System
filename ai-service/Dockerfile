FROM python:3.10-slim

# System deps: build tools (g++ for InsightFace Cython ext) + OpenCV libs
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        build-essential \
        libgl1 \
        libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Create data & models directories
RUN mkdir -p data/embeddings
# models/ is COPY'd from host via "COPY . ." above
# Ensure MiniFASNetV2.onnx exists in ai-service/models/ before building

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]