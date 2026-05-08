# RaceBoard - Multiplayer Typing Race Game

A real-time multiplayer typing race game built with vanilla JavaScript and Firebase. Create rooms, invite friends, and compete in typing challenges with live progress tracking.

## Features

- **Real-time Multiplayer**: Up to 5 players can race simultaneously
- **Customizable Rooms**: Choose text length, paragraph count, and difficulty
- **Live Progress Tracking**: See all racers' progress in real-time
- **Chat System**: Communicate with other players during races
- **Performance Metrics**: Track WPM, accuracy, mistakes, and time
- **Responsive Design**: Works on desktop and mobile devices

## How to Play

1. **Enter Your Name**: Choose a racer name (up to 18 characters)
2. **Create or Join Room**:
   - **Create Room**: Set custom race parameters (text length, paragraphs, difficulty)
   - **Join Room**: Enter a 4-digit room code
3. **Lobby**: Chat with other players and ready up
4. **Race**: Type the displayed text as fast and accurately as possible
5. **Results**: View final standings and statistics

## Setup & Installation

### Prerequisites

- A modern web browser (Chrome, Firefox, Safari, Edge)
- Internet connection for multiplayer features

### Running Locally

1. Clone or download the project files
2. Open `index.html` in your web browser
3. The game will load and you're ready to play!

### File Structure

```
type-race/
├── index.html      # Main HTML file
├── styles.css      # Game styling
├── app.js         # Main application logic
├── ui.js          # UI rendering and interactions
├── utils.js       # Utility functions
├── config.js      # Configuration and prompts
├── firebase.js    # Firebase setup and database operations
└── README.md      # This file
```

## Game Configuration

### Room Settings

- **Paragraph Length**: Short, Medium, Long
- **Paragraph Count**: 1-4 paragraphs
- **Difficulty**: Easy, Medium, Hard

### Prompts

The game includes pre-written prompts categorized by difficulty level, covering topics like productivity, creativity, and general knowledge.

## Technologies Used

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+)
- **Backend**: Firebase Realtime Database
- **Fonts**: Google Fonts (DM Mono, Space Grotesk)
- **Deployment**: Static hosting (GitHub Pages, Netlify, etc.)

## Browser Support

- Chrome 80+
- Firefox 75+
- Safari 13+
- Edge 80+

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is open source. Feel free to use, modify, and distribute.

## Credits

Built with ❤️ for typing enthusiasts everywhere.
