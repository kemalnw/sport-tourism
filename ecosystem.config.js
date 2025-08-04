module.exports = {
  apps: [
    {
      name: "api-dev",
      script: "./bin/www",
      watch: true,
      ignore_watch: ["public/images", ".git"],
      max_memory_restart: "512M",
      exec_mode: "fork",
      env: {
        "NODE_ENV": "development",
        "PORT": "3000",
        "GMAPS_API_KEY": "gmaps_api_key_placeholder",
        "JWT_SECRET_KEY": "jwt_secret",
        "AWS_ACCESS_KEY_ID": "aws_access_key_id_placeholder",
        "AWS_SECRET_ACCESS_KEY": "aws_secret_access_key_placeholder",
        "AWS_DEFAULT_REGION": "ap-southeast-1",
        "AWS_BUCKET": "aws_bucket_placeholder",
        "AWS_BUCKET_URL": "aws_bucket_url_placeholder",
        "AWS_URL": "https://aws_url.cloudfront.net/",
        "MAIL_DRIVER": "smtp",
        "MAIL_HOST": "email-smtp.us-west-2.amazonaws.com",
        "MAIL_PORT": 587,
        "MAIL_USERNAME": "mail_username_placeholder",
        "MAIL_PASSWORD": "mail_password_placeholder",
        "MAIL_ENCRYPTION": "tls",
        "RAJAONGKIR_DEV_KEY": "rajaongkir_dev_key_placeholder",
        "RAJAONGKIR_URL": "https://api.rajaongkir.com",
        "DOKU_URL_PROD": "https://pay.doku.com",
        "DOKU_URL_DEV": "https://staging.doku.com",
        "DOKU_IS_PROD": false,
        "DOKU_STORE_ID": "doku_store_id_placeholder",
        "DOKU_SHARED_KEY": "doku_shared_key_placeholder"
      }
    },
    {
      name: "api",
      script: "./bin/www",
      instances: 1,
      exec_mode: "cluster",
      max_memory_restart: "512M",
      env: {
        "NODE_ENV": "production",
        "PORT": "3000",
        "GMAPS_API_KEY": "gmaps_api_key_placeholder",
        "JWT_SECRET_KEY": "jwt_secret",
        "AWS_ACCESS_KEY_ID": "aws_access_key_id_placeholder",
        "AWS_SECRET_ACCESS_KEY": "aws_secret_access_key_placeholder",
        "AWS_DEFAULT_REGION": "ap-southeast-1",
        "AWS_BUCKET": "aws_bucket_placeholder",
        "AWS_BUCKET_URL": "aws_bucket_url_placeholder",
        "AWS_URL": "https://aws_url.cloudfront.net/",
        "MAIL_DRIVER": "smtp",
        "MAIL_HOST": "email-smtp.us-west-2.amazonaws.com",
        "MAIL_PORT": 587,
        "MAIL_USERNAME": "aws_username_placeholder",
        "MAIL_PASSWORD": "aws_password_placeholder",
        "MAIL_ENCRYPTION": "tls",
        "RAJAONGKIR_DEV_KEY": "rajaongkir_dev_key_placeholder",
        "RAJAONGKIR_URL": "https://api.rajaongkir.com",
        "DOKU_URL_PROD": "https://pay.doku.com",
        "DOKU_URL_DEV": "https://staging.doku.com",
        "DOKU_IS_PROD": false,
        "DOKU_STORE_ID": "doku_store_id_placeholder",
        "DOKU_SHARED_KEY": "doku_shared_key_placeholder"
      }
    }
  ],

  deploy: {
    production: {
      user: 'SSH_USERNAME',
      host: 'SSH_HOSTMACHINE',
      ref: 'origin/master',
      repo: 'GIT_REPOSITORY',
      path: 'DESTINATION_PATH',
      'pre-deploy-local': '',
      'post-deploy': 'npm install && pm2 reload ecosystem.config.js --env production',
      'pre-setup': ''
    }
  }
};

