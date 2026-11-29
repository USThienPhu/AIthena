const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/khong-dung-trong-test';
process.env.JWT_SECRET = 'test-secret-chi-dung-cho-test';
process.env.CLIENT_URL = 'https://aegis.example.com/';
process.env.TRUST_PROXY = '1';

const request = require('supertest');
const { app, io } = require('../src/app');
const env = require('../src/config/env');

const UPLOAD_DIR = path.resolve(__dirname, '../uploads');
const TEST_FILE = 'deploy-config-test.png';

before(() => {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, TEST_FILE), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
});

after(() => {
  fs.rmSync(path.join(UPLOAD_DIR, TEST_FILE), { force: true });
  io.close();
});

describe('parseTrustProxy', () => {
  test('không đặt hoặc để trống thì là 0 (không tin proxy)', () => {
    assert.equal(env.parseTrustProxy(undefined), 0);
    assert.equal(env.parseTrustProxy(''), 0);
    assert.equal(env.parseTrustProxy('  '), 0);
  });

  test('nhận số nguyên từ 0 đến 10', () => {
    assert.equal(env.parseTrustProxy('0'), 0);
    assert.equal(env.parseTrustProxy('1'), 1);
    assert.equal(env.parseTrustProxy('10'), 10);
  });

  for (const bad of ['true', 'false', '-1', '1.5', '11', 'abc', 'loopback']) {
    test(`từ chối giá trị không an toàn "${bad}"`, () => {
      assert.throws(() => env.parseTrustProxy(bad), /TRUST_PROXY/);
    });
  }
});

describe('cấu hình deploy', () => {
  test('CLIENT_URL được bỏ dấu "/" ở cuối', () => {
    assert.equal(env.CLIENT_URL, 'https://aegis.example.com');
  });

  test('TRUST_PROXY=1 thì Express lấy IP người dùng từ X-Forwarded-For', async () => {
    assert.equal(app.get('trust proxy'), 1);
    // Một route tạm chỉ dùng trong test để đọc req.ip.
    const express = require('express');
    const probe = express();
    probe.set('trust proxy', app.get('trust proxy'));
    probe.get('/ip', (req, res) => res.json({ ip: req.ip }));
    const res = await request(probe).get('/ip').set('X-Forwarded-For', '203.0.113.9');
    assert.equal(res.body.ip, '203.0.113.9');
  });

  test('CORS cho phép đúng origin frontend, kể cả khi CLIENT_URL có dấu "/" thừa', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://aegis.example.com');
    assert.equal(res.headers['access-control-allow-origin'], 'https://aegis.example.com');
  });

  test('CORS không cho origin lạ', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://ke-xau.example.com');
    assert.notEqual(res.headers['access-control-allow-origin'], 'https://ke-xau.example.com');
  });

  test('không lộ header X-Powered-By', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  test('ảnh trong /uploads có X-Content-Type-Options: nosniff và đúng loại file', async () => {
    const res = await request(app).get(`/uploads/${TEST_FILE}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.match(res.headers['content-type'], /image\/png/);
  });

  test('/uploads không liệt kê thư mục và không cho đọc ra ngoài thư mục', async () => {
    const list = await request(app).get('/uploads/');
    assert.equal(list.status, 404);
    const traversal = await request(app).get('/uploads/..%2f.env');
    assert.notEqual(traversal.status, 200);
  });
});
