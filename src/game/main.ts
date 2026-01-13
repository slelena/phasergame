import Phaser, { AUTO, Game } from "phaser";
import { Boot } from "./scenes/Boot";
import { GameOver } from "./scenes/GameOver";
import { Game as MainGame } from "./scenes/Game";
import { MainMenu } from "./scenes/MainMenu";
import { Preloader } from "./scenes/Preloader";

const BASE_WIDTH = 576;
const BASE_HEIGHT = 324;

const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: "game-container",
  backgroundColor: "#000000",

  scale: {
    mode: Phaser.Scale.NONE, // IMPORTANT
    width: BASE_WIDTH,
    height: BASE_HEIGHT,
  },

  render: {
    pixelArt: true,
    roundPixels: true,
  },

  antialias: false,

  physics: {
    default: "arcade",
    arcade: {
      gravity: { y: 300, x: 0 },
      debug: false,
    },
  },

  input: {
    gamepad: true,
  },

  scene: [Boot, Preloader, MainMenu, MainGame, GameOver],
};

export default function StartGame(parent: string) {
  return new Game({ ...config, parent });
}

