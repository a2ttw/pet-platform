const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = (_env, argv) => ({
  entry: './src/main.tsx',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: argv.mode === 'production' ? '[name].[contenthash:8].js' : '[name].js',
    clean: true,
    publicPath: '/',
  },
  resolve: { extensions: ['.ts', '.tsx', '.js'] },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: { loader: 'ts-loader', options: { compilerOptions: { noEmit: false } } },
        exclude: /node_modules/,
      },
      { test: /\.css$/, use: ['style-loader', 'css-loader'] },
    ],
  },
  plugins: [new HtmlWebpackPlugin({ template: './public/index.html' })],
  // React 19 + react-dom в минифицированном виде ~214 КБ (gzip ~67 КБ); бюджет 300 КБ на entrypoint реалистичен.
  performance: {
    hints: argv.mode === 'production' ? 'warning' : false,
    maxAssetSize: 244 * 1024,
    maxEntrypointSize: 300 * 1024,
  },
  optimization: {
    runtimeChunk: 'single',
    splitChunks: {
      chunks: 'all',
      cacheGroups: {
        react: {
          test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
          name: 'react',
          priority: 30,
        },
        vendor: {
          test: /[\\/]node_modules[\\/]/,
          name: 'vendor',
          priority: 10,
        },
      },
    },
  },
  devServer: {
    port: 3002,
    historyApiFallback: true,
    proxy: [
      { context: ['/api', '/health'], target: 'http://localhost:4000', ws: true },
    ],
  },
});
