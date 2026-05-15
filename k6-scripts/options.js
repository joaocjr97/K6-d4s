// Gerado automaticamente pelo Dashboard
// Data: 2026-05-15T02:12:20.670Z

export const options = {
    stages: [
        { "duration": "30s", "target": 1 }
    ],
    
    thresholds: {
        'http_req_duration': ['p(95)<2000'],
        'http_req_failed': ['rate<0.01'],
        'checks': ['rate>0.9'],
        'http_req_duration{name:Login}': ['p(99)<5000'],
        'http_req_duration{name:Upload de Arquivo no Cofre}': ['p(99)<8000'],
        'http_req_duration{name:Logout}': ['p(99)<3000'],
    },
    
    noConnectionReuse: false,
    userAgent: 'K6-LoadTest/1.0',
    
    tags: {
        test_type: 'stress',
        environment: 'hotfix',
    },
    
    summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};
