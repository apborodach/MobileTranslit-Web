# MobileTranslit Web

Десктопное SPA-приложение для командной локализации игр на **React + TypeScript + Vite + Tailwind CSS**.
Работает с той же базой **Firebase Cloud Firestore `(default)`**, что и Android-приложение **MobileTranslit**, и разворачивается бесплатно на **GitHub Pages** без серверного бэкенда.

## Быстрый старт

1. Откройте `src/firebaseConfig.ts` и вставьте конфигурацию вашего **Web App** из **Firebase Console** (того же проекта Firebase, к которому подключено Android-приложение).
2. Установите зависимости и запустите локальный сервер:
   ```bash
   npm install
   npm run dev
   ```
3. Для сборки статического сайта:
   ```bash
   npm run build
   ```

## Публикация на GitHub Pages

1. Загрузите содержимое этой папки в корень нового репозитория GitHub (ветка `main`).
2. В настройках репозитория откройте **Settings → Pages → Build and deployment → Source** и выберите **GitHub Actions**.
3. После пуша в ветку `main` workflow `.github/workflows/deploy.yml` автоматически соберёт и опубликует сайт.

## Горячие клавиши редактора

- `Ctrl + Enter` — сохранить перевод текущей строки и перейти к следующей
- `Alt + T` — переключить статус **Техническая** (`TECHNICAL`)
- `Alt + E` — открыть/переключить пометку **На редактуру** (`NEEDS_EDIT`)
- `Shift + Клик` по чекбоксу — выделить диапазон строк для массовых действий
