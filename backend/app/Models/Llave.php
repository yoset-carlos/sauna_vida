<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Llave extends Model
{
    use HasFactory;

    protected $fillable = [
        'numero',
        'estado',
    ];

    public function visitas()
    {
        return $this->belongsToMany(Visita::class, 'llave_visita')->withTimestamps();
    }

    public function visitasConLlave()
    {
        return $this->visitas()->wherePivotNull('devuelta_at');
    }
}
