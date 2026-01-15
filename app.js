require('dotenv').config();

const express = require('express');
const routes = require('./routes');
const bodyParser = require('body-parser');
const logger = require('./utils/logger');
const ThreadCleanupScheduler = require('./service/ThreadCleanupScheduler');

const app = express();

// Thread 정리 스케줄러 초기화
const threadCleanupScheduler = new ThreadCleanupScheduler();
threadCleanupScheduler.start();

app.set('port', process.env.PORT || 5821);
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));

app.use('/', routes);

app.listen(app.get('port'), () => {
    logger.info(`Azure OpenAI 서버 시작됨`, {
        port: app.get('port'),
        env: process.env.NODE_ENV || 'development',
        logLevel: logger.logLevel
    });
});