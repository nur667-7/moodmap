# Макет MoodMap в Figma

- [Макет в Figma](https://www.figma.com/design/rZxsoPkJPQ6g1Vaed1YWmM/MoodMap?node-id=7-423)
- [Кликабельный прототип](https://www.figma.com/proto/rZxsoPkJPQ6g1Vaed1YWmM/MoodMap?node-id=7-423&starting-point-node-id=7%3A423&page-id=7%3A422)

![Обзор макета](overview.png)

## Экраны

| Старт | Вход | Регистрация | Настроение |
| --- | --- | --- | --- |
| ![](screens/01-start.svg) | ![](screens/02-sign-in.svg) | ![](screens/03-create-account.svg) | ![](screens/04-mood.svg) |

| Карта | Место | Сохранённое | Пустое сохранённое |
| --- | --- | --- | --- |
| ![](screens/05-map.svg) | ![](screens/06-place.svg) | ![](screens/07-saved.svg) | ![](screens/08-empty-saved.svg) |

## Файлы

- `overview.png`: все экраны страницы «MoodMap · Revised».
- `screens/`: экраны в SVG.
- `prototype.html`: прототип для просмотра в браузере (открыть локально). Данные мест и время в пути в нём условные, бэкенд не подключён.

Макет является исходной точкой дизайна. Реализованное приложение развивает его: те же палитра (тёплый светлый фон, терракотовый акцент) и сценарий «настроение → карта → место → сохранённое», плюс экраны, которых в макете нет (обзор, «Вечер за 2 часа», профиль, тёмная тема). Иллюстрации карты и сада являются оригинальной векторной графикой.
