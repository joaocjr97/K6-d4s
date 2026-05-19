// Gerado automaticamente pelo Dashboard
// Data: 2026-05-15T05:35:43.068Z

export const options = {
    stages: [
        {
                "duration": "2m",
                "target": 100
        },
        {
                "duration": "3m",
                "target": 100
        }
],

    thresholds: {
        'api_upload_duration':      ['p(95)<20000'],
        'api_signatarios_duration': ['p(95)<12000'],
        'api_envio_duration':       ['p(95)<12000'],
        'http_req_failed':          ['rate<0.01'],
        'checks':                   ['rate>0.9'],
    },

    noConnectionReuse: false,
    userAgent: 'K6-LoadTest/1.0',

    tags: {
        test_type: 'custom',
        environment: 'production',
    },

    summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};
