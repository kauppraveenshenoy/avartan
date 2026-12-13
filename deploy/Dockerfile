FROM python:3.11-slim

WORKDIR /app
COPY server.py ./
COPY backend ./backend
COPY static ./static

RUN mkdir -p /app/data

ENV HOST=0.0.0.0
ENV PORT=8080
ENV DISABLE_DEMO_LOGIN=1

EXPOSE 8080
VOLUME ["/app/data"]

CMD ["python3", "server.py"]
