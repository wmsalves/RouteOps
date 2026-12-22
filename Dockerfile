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

FROM eclipse-temurin:25-jre-alpine
RUN addgroup -S routeops && adduser -S -G routeops routeops
WORKDIR /app
COPY --from=api /build/app/lib/ lib/
COPY --from=api /build/app/routeops.jar ./
USER routeops
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "routeops.jar"]
