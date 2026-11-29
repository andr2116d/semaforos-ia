# Ejecución y pruebas

## Desde un clon

```bash
gh repo clone andr2116d/semaforos-ia
cd semaforos-ia
npm test
npm run evaluate
npm run build
npm start
```

El puerto local por defecto es 4173. La copia autónoma `index.html` se puede abrir directamente sin levantar el servidor.

## Pruebas automatizadas

1. Cobertura exacta de los doce movimientos por las cuatro fases.
2. Llegadas reproducibles con la misma semilla y aumento de demanda en el minuto 30 de E5.
3. Verde mínimo y máximo, 3 s ámbar, 2 s todo rojo y ausencia de servicio en transición.
4. Normalización del estado y respeto de la máscara en la selección.
5. Integridad de 5 637 parámetros, política determinista y conservación vehicular.
6. Rechazo de escenarios, semillas y duraciones inválidos.

El script de evaluación vuelve a comprobar conservación y validez de acciones en 600 episodios (5 escenarios × 30 semillas × 4 controladores). Usa exactamente la misma matriz de llegadas por escenario y semilla para los cuatro. El tiempo de inferencia se mide en Node sobre 5 000 mediciones posteriores al calentamiento. No incluye interfaz, sensores ni actuación física.

## Prueba manual de la web

- Cargar el simulador y confirmar cuatro filas en la comparación y cinco escenarios en la prueba congelada.
- Elegir E5, ejecutar y saltar al minuto 30. El gráfico marca el comienzo del pico y el reloj muestra 30:00.
- Elegir otro controlador sin volver a simular. La misma marca de tiempo se conserva.
- Revisar el detalle de movimientos y los valores Q cuando se muestra el agente.
- Reproducir y pausar. Mover el deslizador hasta el minuto 60.
- Exportar CSV. La traza contiene 3 601 instantes por controlador, incluido el inicial.
- Abrir en pantalla estrecha. Las tablas se pueden desplazar horizontalmente.
- Si se utiliza un video de contexto, seleccionarlo desde el dispositivo y verificar el reproductor local.

## Despliegue

GitHub Pages publica la rama `main` desde la raíz, donde se encuentra el `index.html` autónomo. La pestaña Actions registra el despliegue y la verificación automatizada. Para actualizar la web, regenera el archivo, confírmalo junto con las fuentes y envía los cambios a `main`.

```bash
npm test
npm run evaluate
npm run build
git add index.html web docs scripts tests
git commit -m "Actualiza simulador y evaluación"
git push origin main
gh run list --limit 5
```
