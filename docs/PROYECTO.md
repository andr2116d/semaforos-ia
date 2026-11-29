# Documentación del proyecto

## Problema

Una distribución fija del verde puede dedicar capacidad a movimientos con poca demanda. En una intersección aislada, el objetivo es reducir la cola observable y examinar los efectos sobre espera, flujo de salida y pendientes al terminar el episodio.

## Sistema y modelo

- **Llegadas:** se generan por segundo con una variable Poisson por movimiento. El orden es Norte, Este, Sur y Oeste. Por acceso: izquierda, recto y derecha en proporciones 15 %, 70 % y 15 %.
- **Entorno:** 3 600 s con colas FIFO. Capacidades de 1 440, 1 800 y 1 620 veh/h de verde por movimiento según corresponda. La capacidad fraccionaria se descarta al vaciar una cola o cambiar de fase.
- **Estado:** 12 colas recortadas a 50 veh y escaladas, cuatro indicadores de fase y el tiempo verde dividido entre 60. La cola física se conserva sin recorte.
- **Política:** Double Dueling DQN 17→64→64, ramas V y A con 1 y 4 salidas. La rama online selecciona una fase válida y la red objetivo valora la acción siguiente. La inferencia trabaja con pesos fijos y ε=0.
- **Recompensa:** negativo de la cola total media de los cinco segundos dividida por 600, con mínimo −1.
- **Restricciones:** verde de 10 a 60 s, un grupo activo por vez y 3 s de ámbar más 2 s de todo rojo sin servicio al cambiar. El máximo de verde limita una fase continua. El simulador carece de una regla de máximo rojo por movimiento.
- **Referencias:** fijo de 25 s por fase, Webster con razones críticas calculadas de las tasas iniciales y verde acotado, y actuado cíclico con cola.
- **Web:** HTML, CSS y módulos JavaScript. El motor de Node y el navegador comparten el mismo código y el mismo checkpoint. La compilación incrusta código, estilos y datos para una copia autónoma.
- **Validación:** cada inicialización entrena 1 000 episodios aleatorizados de E1–E4. El checkpoint por corrida se elige con 20 episodios (cinco semillas por escenario) por menor cola total media. El checkpoint final se elige por el mismo criterio entre tres corridas. E5 sólo se usa en prueba.

## Escenarios y tasas centrales

| Escenario | N/E/S/O, veh/h |
| -- | -- |
| E1 Valle | 300 / 300 / 300 / 300 |
| E2 Media | 550 / 550 / 550 / 550 |
| E3 Punta | 850 / 850 / 850 / 850 |
| E4 Desbalance | 800 / 375 / 800 / 375 |
| E5 Pico súbito | 450 por acceso hasta 1 799 s; luego 1 100 |

## Indicadores

| Indicador | Cálculo |
| -- | -- |
| Cola total media | Media de la suma de las doce colas al cierre de cada segundo medido |
| Espera de atendidos | Media del tiempo transcurrido desde la llegada hasta la salida para salidas en la ventana |
| Flujo de salida | Salidas registradas en la ventana × 3 600 / 3 300 |
| Cola residual | Ingresos menos salidas al finalizar; se valida contra la suma de las doce colas |
| Retorno | Suma de 720 recompensas por episodio |

La ventana de evaluación empieza en el segundo 300. Las diferencias pareadas se calculan como cola de referencia menos cola DQN. En la prueba de 30 semillas, el IC del 95 % usa una t de Student sobre 30 diferencias de una misma comparación por escenario. Los intervalos describen la variación por demanda condicionada al checkpoint.

## Archivos

| Archivo | Función |
| -- | -- |
| [engine.mjs](../web/engine.mjs) | Generador, simulación, máscaras y referencias |
| [network.mjs](../web/network.mjs) | La red y su política de inferencia |
| [train.mjs](../scripts/train.mjs) | Replay, Huber, Adam y selección por validación |
| [model.json](../web/model.json) | Tensor por capa serializado como JSON, semilla y metadatos |
| [evaluation.json](../web/evaluation.json) | Resumen, diferencias, intervalos y latencia |
| [evaluacion.csv](evaluacion.csv) | Un registro por episodio y controlador |
| [seleccion.json](seleccion.json) | Resultado de las tres inicializaciones |
| [entrenamiento.json](entrenamiento.json) | Historial completo de la corrida elegida |

El tercer informe documenta una ejecución previa en PyTorch. Esta entrega reconstruye el sistema de forma autónoma en JavaScript y mide sus resultados con un nuevo checkpoint y sus propias realizaciones de llegadas. El escenario es sintético y carece de calibración con aforos reales, peatones, espacio físico de colas y transferencias a otros cruces.
