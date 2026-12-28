// The Night's Books prototype page (try/nights-books.html). Kept out of the game and Case 1 until it has been played.
import '../ui/styles.css';
import { mount } from 'svelte';
import NightsBooks from './NightsBooks.svelte';

mount(NightsBooks, { target: document.getElementById('app')! });
