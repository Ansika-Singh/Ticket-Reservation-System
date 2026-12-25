#!/usr/bin/env bash
set -euo pipefail

# Lead Role (Gateway, Auth & DevOps) — Google Cloud Provisioning Script
# Usage:
#   export PROJECT_ID="your-gcp-project-id"
#   export REGION="asia-south1"
#   ./gateway/scripts/setup-gcp.sh

PROJECT_ID="${PROJECT_ID:?Set PROJECT_ID first (e.g. export PROJECT_ID=ticket-res-gdg)}"
REGION="${REGION:-asia-south1}"
AR_REPO="${AR_REPO:-ticket-reservation}"
GATEWAY_SERVICE="${GATEWAY_SERVICE:-ticket-gateway}"
API_ID="${API_ID:-ticket-api}"
GATEWAY_ID="${GATEWAY_ID:-ticket-gw}"

echo "==> 1. Setting active GCP project: ${PROJECT_ID}"
gcloud config set project "${PROJECT_ID}"

echo "==> 2. Enabling required Google Cloud APIs"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  apigateway.googleapis.com \
  servicemanagement.googleapis.com \
  servicecontrol.googleapis.com \
  firebase.googleapis.com \
  identitytoolkit.googleapis.com

echo "==> 3. Creating Artifact Registry Docker repository (${AR_REPO})"
gcloud artifacts repositories create "${AR_REPO}" \
  --repository-format=docker \
  --location="${REGION}" \
  --description="Docker images for Ticket Reservation System" || true

echo "==> 4. Building and deploying Gateway hello/proxy service via Cloud Build"
gcloud builds submit --config cloudbuild.yaml \
  --substitutions="_REGION=${REGION},_AR_REPO=${AR_REPO},_GATEWAY_SERVICE=${GATEWAY_SERVICE},_FIREBASE_PROJECT_ID=${PROJECT_ID}"

GATEWAY_SERVICE_URL="$(gcloud run services describe "${GATEWAY_SERVICE}" --region "${REGION}" --format='value(status.url)')"
echo "==> Cloud Run Gateway URL: ${GATEWAY_SERVICE_URL}"

echo "==> 5. Rendering OpenAPI config for Google Cloud API Gateway"
RENDERED_SPEC="$(mktemp)"
sed \
  -e "s|\${FIREBASE_PROJECT_ID}|${PROJECT_ID}|g" \
  -e "s|\${GATEWAY_SERVICE_URL}|${GATEWAY_SERVICE_URL}|g" \
  -e "s|\${SEARCH_SERVICE_URL}|${SEARCH_SERVICE_URL:-${GATEWAY_SERVICE_URL}}|g" \
  -e "s|\${EVENT_SERVICE_URL}|${EVENT_SERVICE_URL:-${GATEWAY_SERVICE_URL}}|g" \
  -e "s|\${BOOKING_SERVICE_URL}|${BOOKING_SERVICE_URL:-${GATEWAY_SERVICE_URL}}|g" \
  -e "s|\${API_GATEWAY_HOST}|${API_ID}.apigateway.${PROJECT_ID}.cloud.goog|g" \
  gateway/openapi-gateway.yaml > "${RENDERED_SPEC}"

echo "==> 6. Creating API Gateway API + Config + Gateway"
gcloud api-gateway apis create "${API_ID}" || true
CONFIG_ID="v1-$(date +%Y%m%d%H%M%S)"
gcloud api-gateway api-configs create "${CONFIG_ID}" \
  --api="${API_ID}" \
  --openapi-spec="${RENDERED_SPEC}"
rm -f "${RENDERED_SPEC}"

gcloud api-gateway gateways create "${GATEWAY_ID}" \
  --api="${API_ID}" \
  --api-config="${CONFIG_ID}" \
  --location="${REGION}" || \
gcloud api-gateway gateways update "${GATEWAY_ID}" \
  --api="${API_ID}" \
  --api-config="${CONFIG_ID}" \
  --location="${REGION}"

GW_HOST="$(gcloud api-gateway gateways describe "${GATEWAY_ID}" --location "${REGION}" --format='value(defaultHostname)')"
echo "==> Live API Gateway URL: https://${GW_HOST}"
echo "    Test with: curl https://${GW_HOST}/hello"
