# Nuevo modo en vivo.
## Nuevo rol
### Logica
Vamos a crear un nuevo rol de este rol, vamos a llamar super alumno. Este nuevo rol, el único objetivo que va a tener va a ser el de selnar un temas y al hora de seleccionarlos se va a crear un código. Con este código los estudiantes normales van a poder acceder y se van a conectar en vivo con las preguntas que va a mostrar el súper estudiante. 

Puedes tomar como referencia la app web de kahoot.

### Front-end
- El rol de super estudiante, en la parte del front va a tener solo como un checkbox. Se va a crear de la misma forma como estudiante, solo que ahora va haber un checkbox. Si está clikeado el checkbox, va a acceder a ese rol, si no está clikeado, va a seguir con el rol normal de estudiante.
- El admin va ha poder borrar al super estudiante de manera normal.

### Back-end
- En el Back-end, este rol se va a crear de la misma manera que los demás roles, o sea, va a ser un rol nuevo de manera independiente. Esto quiere decir de que no va a cumplir con las reglas de envolvimiento que tienen los demás. Obviamente, el admin sí lo va a envolver, o sea, el admin sí puede acceder a todos sus funciones que él tiene, Pero, nadie más, ni el profesor que está relacionado con él, ni los estudiantes que estan relacionado con él, osea las demas credenciales no pueden acceder a las funciones que son exclusivas de el ni el a esas funciones. Vuelvo a repetir que el admin si puede acceder a sus funciones.
- Una vez que se borra el super estudiante se borra tambien todos sus datos relacionados, como los rankings que realizo y esas cosas.

## Nueva pagina de el Super estudiante

### Logica
El super estudiante es el que agrupa a los estudiantes al estilo kahoot para que se puedan unir y asi todos juntos poder contestar las preguntas. El super estudiante no contesta las preguntas junto con los demas sino que solo muestra las estadisticas de las respuesta asi como la gestion, al final de cada pregunta el tiene la opcion de continuar o no.

### Front-end
1. El super estudiante elige solo un tema dentro de el grupo(profesor) en el que se encuentra 
2. Luego se le aparece un modal para que elija el numero de preguntas a resolver (0-al maximo que se tiene de esas preguntas) si va haber un limite de tiempo y de cuanto va ha ser. Por defecto van a ser 10 preguntas y sin limite de tiempo
3. En vivo va a empezar a mostrar un código, este código va a tener que ser de siete digitos alpha numericos, separado de tres en cuatro (ejm AS3-KJ34). Esto se va a generar de manera aleatoria y no repetitiva con otro que este activo. 
4. Luego de eso va a poder ver en vivo cuántos estudiantes se han conectado y quiénes son. Obviamente hay se va a ver su nombre de los estudiantes que se unen. De quiénes se han conectado con un mensaje de "Juanito se acaba de conectar" que se acaba de conectar o si alguien se desconecto como "Juanito se acaba de ir". Un pequeño resumen a rival izquierda con el número de personas que se han conectado. Luego, abajo a la derecha, debería de tener un botón para empezar el questionario.
5. Una vez empezado el questionario a el super estudiante se le muestra la pregunta y sus alternativas y al costado o debajo de cada aleternativa se meustra la cantidad de estudiantes que ha resspondido cada alternativa. Si no hay timer, pues tambien va ha aparecer un boton de finalizar pregunta, y en caso haya timer pues se va ha esperar hasta finalizacion del timer. El super estudiante no puede responder la pregunta solo ver cuantos respondieron y finalizar.
6. Una vez vinalizado la pregunta el super estudiante va ha ver una pantalla con el ranking de los mejores estudiantes, esto se va ha calcular de acuerda a respuesta correcta y en el tiempo que se responde. Los estudiantes que respondan bien mas rapido son los que tienen mas puntos y los que responden mas lento, pues tienen menos puntos. Por ultimo los que responden mal no tienen ningun punto. En base a eso se muestra el ranking hasta ese ese momento sobre los 5 primeros estudiantes con sus respectivos puntos. Tambien se muestra un boton de siguiente pregunta para continuar con la siguiente pregunta. Tambien se tiene que mostrar la respuesta correcta y su respectiva explicacion.
7. En cada pregunta se van acumulando los puntos de cada estudiante y asi actualizando el ranking que se muestra al final cada pregunta
8. Si en la ultima pregunta no hay timer, pues el boton de finalizar pregunta va ha cambiar a finalizar prueba. En caso haya timer pues de manera automatica se va ha finalizar.
9. Una vez terminada la ultima pregunta, considera finalizado el questionario. Cosa que hay ya no se muestra simplemente el ranking como es normal sino que se realiza una animacion mostrando primero al tercer estudiante, junto con su cantidad de puntos, luego al segundo estudiante junto con su cantidad de puntos y al finalizar el primer estudiante con su cantidad de puntos. Todo esto tiene que ser animado. Luego de finalizado la animacion se muestran los 3 estudiantes en su respectivo podio y todos los demas en orden descendente.
10. Una ves mostrado todo ese podio pues va ha aparecer para cerrar la ventana. 
11. Una ves cerrada la ventana solo se va ha guardar el raking final por si el super estudiante quiere volver a verlo.

Nota: si el super estudiante ya entron en el proceso de mostrar la primera primera pregunta, osea ya hiso click en el boton de empezar, pues cada vez que intente salir o recargar la pagina, se le va ha mostrar un modal con un aviso de alerta en el cual se le va ha indicar que todo lo que acaba de crear se va ha perder. 

### Back-end
- Se van a crear los respectivos endpoints en el cual solo el super estudiante y el admin van a tener accesso. 
- Para el envivo de las preguntas, va ha tener que ser una tabla temporal o algo similar ya que esa tabla tiene que ser lo mas rapida posible para mantener bien el en vivo sin lag y ademas para que luego de un sierto tiemo (1 semana) se borren todos sus datos, ya que el resultado final va ha estar en otra tabla.

## Nueva seccion para el estudiante
### Logica
Ahora el estudiante va ha tener una nueva seccion en la cual se va ha poder conectar en vivo junto con otros estudiantes. Esto para que pueda resolver las preguntas junto con el super estudiante en vivo y en directo.

### Front-end
1. Va ha existir esta nueva seccion en la cual solo le va ha parecer un input en el centro con la escritura de ingresa el codigo que que se te proporcina. El input va ha tener que ser tener que tener un "-" para que ingrese 3 letras alfanumericas antes y 4 despues de el "-"
2. Una ves rellenado el codigo, se le va ha poder permitir hacer click en el boton conectar y se le va ha mostrar una de las siguientes cosas segun sea el caso.
- Un Modal con que el codigo no existe o fue escrito mal.
- Un Modal con el mensaje de que ya no es posible ingresar a la salir.
- Una pantalla con la mascota feliz diciendo que espere hasta que el duenio de la sala le de a empezar.
3. Una ves que el duenio de la sala le dio a empezar, pues se le va ha mostrar la pregunta junto con las 4 alternativas. Una vez que le haga click en una de las preguntas le va ha mostrar la mascota diciendole a que espere que la pregunta finalize para ver sus resultados.
4. Una vez vinalizada la pregunta se le va ha mostrar uno de los siguientes caso
- Respospondiste bien la pregunta, te ganaste +x puntos.
- Que mal ya lo vas a conseguir. Junto con +0 puntos. Tambien 
En ambos casos siempre se le va ha mostrar la cantidad de puntos totales y su puesto (no se meustra la cantidad total de estudiantes solo el puesto en el que se encuentra). Tambien en ambos se muestra la mascota.
5. Una ves que el super estudiante le da ha siguiente pregunta, pues otra ves se le muestra las preguntas y continua el proceso de manera normal, mientras el estudiante acumula puntos y va cambiando su puesto en el ranking.
6. Una vez finalizado la encuesta le va ha aparecer en una pantalla con la mascota diciendo algo como calculando los resultados finalez; esto se va ha mostrar hasta que la animacion de el super estudiante termine. Una ves terminada se el va ha mostrar su ranking en el cual ha quedado.

NOTA1: cada estudiante que intente salir de la seccion o intente recargar, una ves que ha ingresado, pues se le va ha mostrar un modal con la advertencia de que va ha salir de la sala.
NOTA2: Esto no afecta a el ranking de la seccion "Mi progreso" de el estudiante. Ademas no se guardan los datos de las salas anteriores en las que estuvo.

### Back-end
Vamos a usar las misma tabla rapida que en la descripcion anterior.


## Cosas a tomar en cuenta.
- Se va permitir de manera normal hasta 50 estudiantes y una vez de que se supere ese numero, pues se le va ha aparecer una advertencia a el super estudiante de que con mas de 50 estudiantes dentro de su sala es altamente probable de que experimente algunos retrasos en las respuestas. El super estudiante ya puede decidir ignorarlo o no.
- Una ves de que se superen los 150 estudiantes ya tambien no va ha ser solo una advertencia sino un error, diciendo de que no se puede avanzar con el questionario debido a que hay demasiados estudiantes conectados y que se comunique con el responsable para poder solucionarlo (esto junto a un boton que le va ha dirigir a nuestro whatsapp junto con un mensaje de tengo un problema con mi sala y esque tengo mas de 150 estudiante y la aplicacion no me deja. o algo parecido) Recuerda siempre usar la misma variable de whatsapp ya que puede que en un futuro lo cambiemos y no quiero tener el problema de tener que cambiarlo en todos los lugares.
