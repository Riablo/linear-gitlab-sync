import { config, type LogLevel } from "./config";

const priorities: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

function shouldLog(level: LogLevel) {
  return priorities[level] >= priorities[config.LOG_LEVEL];
}

function write(level: LogLevel, message: string, extra?: Record<string, unknown>) {
  if (!shouldLog(level)) {
    return;
  }

  const payload = {
    level,
    message,
    time: new Date().toISOString(),
    ...extra
  };

  const line = JSON.stringify(payload);

  if (level === "error") {
    console.error(line);
    return;
  }

  if (level === "warn") {
    console.warn(line);
    return;
  }

  console.log(line);
}

export const logger = {
  debug(message: string, extra?: Record<string, unknown>) {
    write("debug", message, extra);
  },
  info(message: string, extra?: Record<string, unknown>) {
    write("info", message, extra);
  },
  warn(message: string, extra?: Record<string, unknown>) {
    write("warn", message, extra);
  },
  error(message: string, extra?: Record<string, unknown>) {
    write("error", message, extra);
  }
};

