@props(['title' => null, 'heroNav' => false, 'portal' => false])
@include('layouts.app', ['title' => $title, 'heroNav' => $heroNav, 'portal' => $portal, 'slot' => $slot])
