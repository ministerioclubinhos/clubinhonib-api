/**
 * S3-compatible endpoint used only by the local stack (LocalStack).
 *
 * Production never sets `AWS_S3_ENDPOINT`: the SDK talks to AWS and the public
 * URLs keep the `bucket.s3.amazonaws.com` form. Locally, `run.sh local` points
 * it at LocalStack so no development or E2E run ever touches the real bucket.
 */
export const S3_ENDPOINT_CONFIG_KEY = 'AWS_S3_ENDPOINT';

/**
 * LocalStack accepts any credentials; these fixed placeholders guarantee that
 * a real AWS key or role is never sent to the local endpoint.
 */
export const S3_LOCAL_ENDPOINT_CREDENTIALS = {
  accessKeyId: 'test',
  secretAccessKey: 'test',
} as const;
