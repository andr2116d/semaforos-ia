# Semáforos IA

Simulador interactivo de una intersección de cuatro accesos. Un agente Double Dueling DQN decide qué fase activar y se compara con tiempo fijo, Webster adaptado y control actuado bajo las mismas llegadas.

[**Abrir simulador**](https://andr2116d.github.io/semaforos-ia/) · [**Documentación**](docs/PROYECTO.md) · [**Código**](web/) · [**Ejecución y pruebas**](docs/PRUEBAS.md) · [**GitHub Actions**](https://github.com/andr2116d/semaforos-ia/actions)

## Demo en un minuto

1. Selecciona **E4 · Demanda desbalanceada** y semilla **30000**. Ejecuta la comparación.
2. Presiona **Ir a 30:00** o mueve el reloj. Cambia entre **Agente DQN** y **Tiempo fijo**. Observa las colas y las salidas al mismo segundo.
3. Abre **Evaluación** y compara cola media, espera, salidas y cola residual. Cada fila usa las mismas llegadas.
4. Prueba **E5 · Pico súbito**. Desde el minuto 30 la demanda aumenta de 450 a 1 100 veh/h por acceso. En **Modelo** puedes consultar los valores Q y las fases bloqueadas.
5. Exporta la traza CSV o descarga el JSON de la evaluación. En la sección de resultados puedes reproducir un video local de contexto.

## Ejecutar y reproducir

Abre `index.html` en un navegador moderno para usar la versión autónoma. Funciona sin servidor ni conexión. Para trabajar con los módulos se requiere Node.js 22 o superior.

```bash
npm test
npm start
# Abrir http://127.0.0.1:4173
npm run evaluate
npm run build
```

`npm run evaluate` recrea la prueba congelada. El comando de entrenamiento utiliza 1 000 episodios si se pasa ese presupuesto. Guarda el mejor checkpoint según la cola de validación. Para reproducir las tres inicializaciones y publicar el mejor checkpoint por validación, usa `npm run reproduce`.

## Alcance

La demanda es Poisson sintética. El modelo trabaja con colas FIFO, doce movimientos, cuatro fases, verde de 10 a 60 segundos y cinco segundos de transición sin descarga. Los indicadores describen una intersección aislada dentro del simulador. El video opcional es material de contexto y se reproduce en el dispositivo.
