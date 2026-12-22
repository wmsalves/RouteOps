FROM node:24-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM eclipse-temurin:25-jdk AS api
WORKDIR /build
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
# Em uma camada própria, para uma mudança só no código não baixar as dependências de novo.
RUN sh ./mvnw --batch-mode --quiet dependency:go-offline
COPY src/ src/
COPY --from=web /web/dist/ src/main/resources/static/
# Os testes rodam no CI, antes da imagem.
RUN sh ./mvnw --batch-mode --quiet package -Dmaven.test.skip=true \
    && mv target/*.jar routeops.jar \
    && java -Djarmode=tools -jar routeops.jar extract --destination app

FROM eclipse-temurin:25-jre-alpine AS runtime
RUN addgroup -S routeops && adduser -S -G routeops routeops
WORKDIR /app
COPY --from=api /build/app/lib/ lib/
COPY --from=api /build/app/routeops.jar ./

# Uma execução de verdade ensina ao Java quais classes carregar; com esse cache, a partida gasta muito menos CPU.
# Precisa ser o mesmo Java e o mesmo jar da imagem final. O banco e o segredo só existem nesta etapa.
# O banco é desligado no fim: alguns construtores, como o do Render, só encerram a etapa quando não sobra processo.
FROM runtime AS training
RUN apk add --no-cache postgresql17 \
    && install -d -o postgres /run/postgresql /tmp/db \
    && su postgres -s /bin/sh -c "initdb -D /tmp/db -A trust && pg_ctl -D /tmp/db -w start && createdb routeops && pg_ctl -D /tmp/db -w stop"
RUN su postgres -s /bin/sh -c "pg_ctl -D /tmp/db -w start" \
    && { SPRING_PROFILES_ACTIVE=demo DB_USERNAME=postgres JWT_SECRET=used-only-to-train-the-startup-cache \
         java -XX:AOTCacheOutput=/app/routeops.aot -jar routeops.jar & } \
    && app=$! \
    && for attempt in $(seq 60); do \
         wget -q -O /dev/null http://127.0.0.1:8080/actuator/health/readiness && break; sleep 1; \
       done \
    && wget -q -O /dev/null --header "Content-Type: application/json" --post-data '{"role":"OPERATOR"}' \
         http://127.0.0.1:8080/api/v1/demo/sessions \
    && kill "$app" \
    && { wait "$app" || true; } \
    && su postgres -s /bin/sh -c "pg_ctl -D /tmp/db -w stop" \
    && test -s /app/routeops.aot

FROM runtime
COPY --from=training /app/routeops.aot ./
USER routeops
EXPOSE 8080
# O cache traz objetos prontos, e o Java não sobe se a memória inicial for pequena demais para eles.
ENTRYPOINT ["java", "-Xms64m", "-XX:AOTCache=/app/routeops.aot", "-jar", "routeops.jar"]
