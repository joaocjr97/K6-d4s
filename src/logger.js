const winston = require('winston');
const path = require('path');

// Formato customizado para logs
const logFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.printf(({ timestamp, level, message, stack }) => {
        if (stack) {
            return `[${timestamp}] [${level.toUpperCase()}] ${message}\n${stack}`;
        }
        return `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    })
);

// Configuração do Winston Logger
const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: logFormat,
    transports: [
        // Console - todos os níveis
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.timestamp({ format: 'HH:mm:ss' }),
                winston.format.printf(({ timestamp, level, message }) => {
                    return `[${timestamp}] ${level}: ${message}`;
                })
            )
        }),

        // Arquivo - ERRO - rotação diária
        new winston.transports.File({
            filename: path.join(__dirname, '..', 'logs', 'error.log'),
            level: 'error',
            maxsize: 5242880, // 5MB
            maxFiles: 10,
        }),

        // Arquivo - WARN - rotação diária
        new winston.transports.File({
            filename: path.join(__dirname, '..', 'logs', 'warn.log'),
            level: 'warn',
            maxsize: 5242880, // 5MB
            maxFiles: 10,
        }),

        // Arquivo - TODOS os logs - rotação diária
        new winston.transports.File({
            filename: path.join(__dirname, '..', 'logs', 'combined.log'),
            maxsize: 10485760, // 10MB
            maxFiles: 14,
        }),

        // Arquivo - INFO específico do K6 (testes executados)
        new winston.transports.File({
            filename: path.join(__dirname, '..', 'logs', 'k6-tests.log'),
            level: 'info',
            maxsize: 10485760, // 10MB
            maxFiles: 30,
        }),
    ],
    // Não encerrar em exceções não capturadas
    exitOnError: false,
});

// Stream para integração com Morgan (HTTP logs)
logger.stream = {
    write: (message) => {
        logger.info(message.trim());
    },
};

module.exports = logger;

