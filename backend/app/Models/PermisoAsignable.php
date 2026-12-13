<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PermisoAsignable extends Model
{
    protected $table = 'permissions';
    public $timestamps = false;
    protected $fillable = ['code', 'name', 'module', 'delegable'];
    protected $casts = ['delegable' => 'boolean'];
}
