FROM node:22-alpine AS builder
ARG PORTAL=candidate-portal
ARG VITE_BASE_PATH=/
ARG VITE_API_BASE_URL=/api/v1

ENV VITE_BASE_PATH=${VITE_BASE_PATH}
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

WORKDIR /workspace
COPY frontend/package.json ./
COPY frontend/shared-ui ./shared-ui
COPY frontend/candidate-portal ./candidate-portal
COPY frontend/employer-portal ./employer-portal
COPY frontend/employee-portal ./employee-portal
COPY frontend/admin-portal ./admin-portal

RUN npm install --no-audit --no-fund
RUN npm --workspace=${PORTAL} run build

FROM nginx:1.27-alpine
ARG PORTAL=candidate-portal
COPY --from=builder /workspace/${PORTAL}/dist /usr/share/nginx/html
RUN printf 'server {\n  listen 80;\n  root /usr/share/nginx/html;\n  index index.html;\n  location / { try_files $uri $uri/ /index.html; }\n}\n' > /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
