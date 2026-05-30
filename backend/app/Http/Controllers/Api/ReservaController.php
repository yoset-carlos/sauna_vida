<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Reserva;
use App\Models\Cliente;
use Illuminate\Http\Request;

class ReservaController extends Controller
{
    public function index()
    {
        return response()->json(
            Reserva::with(['cliente', 'servicios'])
                ->whereIn('estado', ['pendiente', 'confirmada'])
                ->orderBy('fecha_reserva', 'asc')
                ->get()
        );
    }

    public function store(Request $request)
    {
        $request->validate([
            'dni' => 'required|string',
            'nombre' => 'required|string',
            'fecha_reserva' => 'required|date|after:now',
            'numero_personas' => 'required|integer|min:1',
            'adelanto' => 'nullable|numeric|min:0',
            'observaciones' => 'nullable|string',
            'servicio_ids' => 'nullable|array',
            'servicio_ids.*' => 'exists:servicios,id'
        ]);

        // Buscar o crear cliente
        $cliente = Cliente::firstOrCreate(
            ['dni' => $request->dni],
            ['nombre' => $request->nombre]
        );

        $reserva = Reserva::create([
            'cliente_id' => $cliente->id,
            'fecha_reserva' => $request->fecha_reserva,
            'numero_personas' => $request->numero_personas,
            'adelanto' => $request->adelanto ?? 0,
            'observaciones' => $request->observaciones,
            'estado' => 'confirmada'
        ]);

        if ($request->has('servicio_ids')) {
            $reserva->servicios()->attach($request->servicio_ids);
        }

        return response()->json([
            'message' => 'Reserva registrada con éxito',
            'reserva' => $reserva->load(['cliente', 'servicios'])
        ]);
    }

    public function cancel($id)
    {
        $reserva = Reserva::findOrFail($id);
        $reserva->update(['estado' => 'cancelada']);

        return response()->json(['message' => 'Reserva cancelada']);
    }

    public function complete($id)
    {
        $reserva = Reserva::findOrFail($id);
        $reserva->update(['estado' => 'completada']);

        return response()->json(['message' => 'Reserva marcada como completada']);
    }
}
