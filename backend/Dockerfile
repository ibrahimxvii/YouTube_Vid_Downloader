FROM python:3.12-slim

# ffmpeg is required by yt-dlp to merge separate video/audio streams.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# The platform (e.g. Render) injects PORT; app.core.config.Settings reads it
# from the environment, defaulting to 8000 if unset.
EXPOSE 8000

CMD ["python", "-m", "app.main"]
