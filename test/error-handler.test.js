const test = require('node:test');
const assert = require('node:assert/strict');
const { errorHandler } = require('../src/middleware/errorHandler');

function captureResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

test('malformed JSON errors are returned as actionable client errors', () => {
  const response = captureResponse();

  errorHandler(
    { status: 400, type: 'entity.parse.failed', message: 'parser details' },
    {},
    response,
    () => assert.fail('Unexpected error forwarding.')
  );

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Request body must contain valid JSON.'
  });
});

test('unexpected errors keep internal details out of API responses', () => {
  const response = captureResponse();
  const originalError = console.error;
  console.error = () => {};
  try {
    errorHandler(
      new Error('database connection string must not be exposed'),
      {},
      response,
      () => assert.fail('Unexpected error forwarding.')
    );
  } finally {
    console.error = originalError;
  }

  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.body, {
    success: false,
    message: 'An unexpected server error occurred.'
  });
});
