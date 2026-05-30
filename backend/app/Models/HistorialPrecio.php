<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class HistorialPrecio extends Model
{
    use HasFactory;

    protected $table = 'historial_precios';

    protected $fillable = [
        'target_type',
        'target_id',
        'precio_anterior',
        'precio_nuevo',
        'user_id',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
