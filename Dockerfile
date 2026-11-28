# Build stage
FROM node:22-alpine AS build
WORKDIR /source
# HUSKY=0: the build context has no .git, so skip the `prepare` hook install.
ENV HUSKY=0
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig*.json angular.json ./
COPY scripts/ ./scripts/
COPY src/ ./src/
# Release version from CI (MAJOR.BUILD). Declared after the install so a new
# version does not invalidate the npm ci layer.
ARG APP_VERSION=dev
RUN npm run release:version "$APP_VERSION" && ./node_modules/.bin/ng build

# Final stage
FROM nginx:alpine AS final
ARG APP_VERSION=dev
LABEL org.opencontainers.image.version="${APP_VERSION}"
EXPOSE 80
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /source/dist/ja3an-fe-superadmin/* /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
CMD ["nginx", "-g", "daemon off;"]
