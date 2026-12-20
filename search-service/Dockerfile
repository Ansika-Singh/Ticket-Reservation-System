# syntax=docker/dockerfile:1

# ---- Build stage: runs on the builder's own CPU, the jar is platform independent ----
FROM --platform=$BUILDPLATFORM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q -DskipTests package

# ---- Runtime stage ----
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /build/target/*.jar app.jar

# Run as a non-root user
USER 1001

EXPOSE 8081

# Elasticsearch location is set through an environment variable, for example:
#   SPRING_ELASTICSEARCH_URIS=http://elasticsearch:9200
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
