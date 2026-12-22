# Feedback site of ITMO.Widgets (fb.widgets.alllexey.dev): React + Astryx frontend embedded into a static Go binary.
FROM node:24-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json web/.npmrc ./
COPY web/vendor ./vendor
RUN npm ci --no-audit --no-fund
COPY web/ ./
ARG FEEDBACK_BASE=/
ENV FEEDBACK_BASE=$FEEDBACK_BASE
RUN npm run check && npm test && npm run build

FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
COPY --from=web /web/dist ./web/dist
RUN go vet ./... && go test ./... && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /feedback .

FROM scratch
COPY --from=build /feedback /feedback
USER 1000:1000
EXPOSE 8080
ENTRYPOINT ["/feedback"]
