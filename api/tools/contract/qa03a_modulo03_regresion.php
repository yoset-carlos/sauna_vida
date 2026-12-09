<?php
if(PHP_SAPI!=='cli')exit;
$qa=getenv('M03A_REGRESSION_DB')?:'sauna_m03a_qa';
if(!in_array($qa,['sauna_m03a_qa','sauna_m03_qa'],true)) throw new RuntimeException('Solo bases QA');
$source=str_replace('sauna_m03_qa',$qa,file_get_contents(__DIR__.'/modulo03_regresion.php'));
eval(substr($source,5));
